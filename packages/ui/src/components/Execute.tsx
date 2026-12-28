import type { ClientStatus, ExecResult, WireEvent } from "@vkma.dev/protocol";
import { useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import {
	EMPTY_EXECUTE_DRAFT,
	EMPTY_PARAMS,
	resolveExecuteTarget,
	type ExecuteDraft,
} from "../lib/execute-draft.ts";
import { requestCode, shortId } from "../lib/format.ts";
import { nextParamsText } from "../lib/params-prefill.ts";
import { apiMethod, apiStub } from "../lib/sandbox-call.ts";
import { useCallPaste } from "../lib/use-call-paste.ts";
import { ClientSelect } from "./ClientSelect.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { EventNameField } from "./EventNameField.tsx";
import { IconButton } from "./IconButton.tsx";
import { CheckIcon, CrossIcon, TimelineIcon } from "./icons.tsx";
import { JsonTree } from "./JsonTree.tsx";
import { ParamsEditor } from "./ParamsEditor.tsx";

type Pending =
	| { state: "pending" }
	| { state: "done"; result: ExecResult }
	| { state: "cancelled" };

function resultPanel(result: ExecResult) {
	switch (result.status) {
		case "ok":
			return { tone: "ok" as const, title: "Response", payload: result.payload };
		case "error":
			return { tone: "error" as const, title: "Error response", payload: result.payload };
		case "timeout":
			return {
				tone: "warn" as const,
				title: "Timeout",
				payload: "No client answered within 60s — is the target app still open?",
			};
		case "no-client":
			return {
				tone: "warn" as const,
				title: "No such client",
				payload: `${shortId(result.clientId)} is not connected anymore.`,
			};
		case "forbidden":
			return {
				tone: "warn" as const,
				title: "Outside this panel's scope",
				payload: `${shortId(result.clientId)} is not this embedded panel's client.`,
			};
	}
}

export function Execute({
	clients,
	events,
	execute,
	suggestedEvents,
	paramsStub,
	fixedClientId,
	emptyState,
	draft,
	onDraftChange,
}: {
	clients: ClientStatus[];
	events: WireEvent[];
	execute: (
		clientId: string,
		name: string,
		params: Record<string, unknown> | undefined,
	) => Promise<ExecResult>;
	/** Catalogue event names to suggest beyond what the session has seen. */
	suggestedEvents?: readonly string[];
	/**
	 * Payload stub for a catalogue event, prefilled into Params when the name
	 * is picked. Only consulted for names absent from the timeline.
	 */
	paramsStub?: (name: string) => Record<string, unknown> | undefined;
	/** Embedded mode: the panel is bound to this client only. */
	fixedClientId?: string;
	/** Overrides the "no clients" card (surfaces with other capture modes). */
	emptyState?: ReactNode;
	/**
	 * The form's state, owned by the consumer: restored on mount (the
	 * extension persists it across page reloads) and shared live between
	 * its surfaces. With a draft the form keeps nothing of its own, every
	 * edit reports through `onDraftChange`. `undefined` means "not loaded
	 * yet": the form then starts empty and adopts the draft once it lands.
	 * Omit both and the form keeps its own state.
	 */
	draft?: ExecuteDraft;
	onDraftChange?: (draft: ExecuteDraft) => void;
}) {
	const knownNames = useMemo(() => {
		const names = new Set<string>(suggestedEvents);
		for (const event of events) {
			names.add(event.name);
		}
		return [...names].toSorted();
	}, [suggestedEvents, events]);

	// The form's state: the consumer's draft when it supplies one, the
	// panel's own otherwise. One object, so an edit that touches two
	// fields (picking an event also fills its params) is one update.
	const [ownDraft, setOwnDraft] = useState<ExecuteDraft>(EMPTY_EXECUTE_DRAFT);
	const form = draft ?? ownDraft;
	const setForm = (next: ExecuteDraft): void => {
		if (draft !== undefined) {
			onDraftChange?.(next);
		} else {
			setOwnDraft(next);
		}
	};
	const { target, name, paramsText, lastAutoFill } = form;
	const { onPaste, invalidPaste } = useCallPaste(form, imported =>
		setForm({
			...form,
			name: imported.name,
			paramsText: JSON.stringify(imported.params, null, 2),
			lastAutoFill: undefined,
		}),
	);
	// Derived, not stored: clients land after this component mounts (the
	// state snapshot follows the connect), so a stored id would stay `""`
	// forever, and every Send would silently no-op. Falls back to the
	// latest client while nothing is picked and when a picked client has
	// disconnected. A target restored from a draft outlives its client on
	// a page reload: resolveExecuteTarget then follows it to the same
	// page's new client before giving up.
	const activeTarget = fixedClientId ?? resolveExecuteTarget(clients, target, form.targetUrl);
	const [pending, setPending] = useState<Pending>();
	// Identifies the in-flight execute: Cancel bumps it, so the abandoned
	// call's late settlement (real result or the store's 60s timeout) finds
	// a stale token and is ignored.
	const pendingTokenRef = useRef(0);

	const pickTarget = (next: string) => {
		setForm({
			...form,
			target: next,
			targetUrl: clients.find(client => client.clientId === next)?.url,
		});
	};

	const pickName = (next: string) => {
		const stub = next.trim() === apiMethod ? apiStub() : paramsStub?.(next.trim());
		// Only the params text the form wrote itself (a catalogue stub) is
		// replaced on a pick; anything else may be the user's work and
		// stays. nextParamsText decides against lastAutoFill.
		const text = stub
			? nextParamsText(paramsText, stub, lastAutoFill, EMPTY_PARAMS)
			: undefined;
		setForm({
			...form,
			name: next,
			paramsText: text ?? paramsText,
			lastAutoFill: text ?? lastAutoFill,
		});
	};

	const paramsError = useMemo(() => {
		const text = paramsText.trim();
		if (text === "") {
			return undefined;
		}
		try {
			const parsed: unknown = JSON.parse(text);
			// The wire contract is a params OBJECT. Arrays and scalars would
			// only die later at the werpc zod boundary, as a generic error.
			if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
				return "Params must be a JSON object";
			}
			return undefined;
		} catch (error) {
			return error instanceof Error ? error.message : "Invalid JSON";
		}
	}, [paramsText]);

	const send = async () => {
		if (!activeTarget || name.trim() === "" || paramsError) {
			return;
		}
		const token = ++pendingTokenRef.current;
		setPending({ state: "pending" });
		try {
			const result = await execute(
				activeTarget,
				name.trim(),
				paramsText.trim() === "" ? undefined : JSON.parse(paramsText),
			);
			if (pendingTokenRef.current !== token) {
				return;
			}
			setPending({ state: "done", result });
		} catch (error) {
			if (pendingTokenRef.current !== token) {
				return;
			}
			setPending({
				state: "done",
				result: {
					status: "error",
					payload: error instanceof Error ? error.message : String(error),
				},
			});
		}
	};

	// A cancel stops the WAIT, not the request: the bridge call cannot be
	// unsent, and a late answer still lands in the timeline. The store keeps
	// its pending entry until its own timeout. Harmless: the result is
	// dropped by the token guard above.
	const cancel = () => {
		pendingTokenRef.current++;
		setPending({ state: "cancelled" });
	};

	return (
		<section
			className="scroll-area min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6"
			aria-label="Execute"
		>
			<div className="mx-auto flex max-w-xl flex-col gap-4">
				{clients.length === 0 ? (
					(emptyState ?? (
						<p className="rounded-lg border border-neutral-200 bg-white p-4 text-xs leading-relaxed text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
							No connected clients. Open the mini app with the devtools plugin — then
							execute bridge events here.
						</p>
					))
				) : (
					<>
						{!fixedClientId && (
							<div className="flex flex-col gap-1.5">
								<span className="text-xs font-medium text-neutral-500">Target</span>
								<ClientSelect
									className="w-full"
									ariaLabel="Target"
									clients={clients}
									value={activeTarget}
									onValueChange={pickTarget}
								/>
							</div>
						)}

						<label className="flex flex-col gap-1.5" onPaste={onPaste}>
							<span className="text-xs font-medium text-neutral-500">Event</span>
							<EventNameField
								events={knownNames}
								value={name}
								onValueChange={pickName}
								placeholder="VKWebApp… or bridge.send(…)"
								ariaLabel="Event"
							/>
						</label>

						<div className="flex flex-col gap-1.5" onPaste={onPaste}>
							{invalidPaste && (
								<span role="status" className="text-xs text-red-500">
									Paste a single bridge.send call with literal values only.
								</span>
							)}
							<div className="flex items-center gap-2 text-xs font-medium text-neutral-500">
								<label htmlFor="execute-params">Params</label>
								{paramsError && (
									<span className="font-normal text-red-500">{paramsError}</span>
								)}
								<IconButton
									className="ml-auto"
									size="sm"
									label="Format JSON"
									disabled={!!paramsError}
									onClick={() =>
										setForm({
											...form,
											paramsText: JSON.stringify(
												JSON.parse(paramsText.trim() || "{}"),
												null,
												2,
											),
										})
									}
								>
									<TimelineIcon width={14} height={14} />
								</IconButton>
								<CopyButton
									label="Copy as code"
									disabled={!name.trim() || !!paramsError}
									text={() =>
										requestCode(
											name.trim(),
											JSON.parse(paramsText.trim() || "{}"),
										)
									}
								/>
							</div>
							<ParamsEditor
								name={name}
								value={paramsText}
								onChange={text => setForm({ ...form, paramsText: text })}
							>
								{props => (
									<textarea
										{...props}
										id="execute-params"
										className="scroll-area rounded-md border border-neutral-200 bg-white p-2.5 font-mono text-xs leading-relaxed dark:border-neutral-800 dark:bg-neutral-900"
									/>
								)}
							</ParamsEditor>
						</div>

						<div className="flex items-center gap-3">
							<button
								type="button"
								onClick={() => void send()}
								disabled={
									activeTarget === "" ||
									name.trim() === "" ||
									paramsError !== undefined ||
									pending?.state === "pending"
								}
								className="h-8 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
							>
								{pending?.state === "pending" ? "Sending…" : "Send"}
							</button>
							{pending?.state === "pending" && (
								<button
									type="button"
									onClick={cancel}
									className="h-8 rounded-md border border-neutral-200 px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
								>
									Cancel
								</button>
							)}
							<span className="text-[11px] text-neutral-400">
								The request also appears in the timeline.
							</span>
						</div>

						{pending?.state === "cancelled" && (
							<div
								className="rounded-lg border border-neutral-200 bg-neutral-500/[0.04] p-3 dark:border-neutral-800"
								role="status"
							>
								<p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
									Cancelled
								</p>
								<p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
									Stopped waiting — the request cannot be unsent. If the app
									answers late, it still lands in the timeline.
								</p>
							</div>
						)}

						{pending?.state === "done" &&
							(() => {
								const panel = resultPanel(pending.result);
								return (
									<div
										className={`flex flex-col rounded-lg border p-3 ${
											panel.tone === "ok"
												? "border-emerald-600/30 bg-emerald-500/[0.06]"
												: panel.tone === "error"
													? "border-red-500/30 bg-red-500/[0.06]"
													: "border-amber-500/30 bg-amber-500/[0.06]"
										}`}
										role="status"
									>
										<p className="flex items-center gap-1.5 text-xs font-medium">
											{panel.tone === "ok" && (
												<CheckIcon
													width={13}
													height={13}
													className="text-emerald-600"
												/>
											)}
											{panel.tone === "error" && (
												<CrossIcon
													width={13}
													height={13}
													className="text-red-500"
												/>
											)}
											{panel.title}
										</p>
										<div className="scroll-area mt-2 max-h-[55vh] flex-1 overflow-auto font-mono text-[11px] leading-relaxed text-neutral-700 dark:text-neutral-300">
											<JsonTree value={panel.payload ?? null} />
										</div>
									</div>
								);
							})()}
					</>
				)}
			</div>
		</section>
	);
}
