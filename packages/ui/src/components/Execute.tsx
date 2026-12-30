import type { ClientStatus, ExecResult, WireEvent } from "@vkma.dev/protocol";
import { redactPayload } from "@vkma.dev/protocol";
import {
	useCallback,
	useImperativeHandle,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { ReactNode, Ref } from "react";
import { useI18n } from "../i18n.tsx";
import {
	EMPTY_EXECUTE_DRAFT,
	EMPTY_PARAMS,
	resolveExecuteTarget,
	type ExecuteDraft,
} from "../lib/execute-draft.ts";
import { shortId } from "../lib/format.ts";
import { nextParamsText } from "../lib/params-prefill.ts";
import {
	apiMethod,
	apiDocs,
	bridgeDocs,
	apiParams,
	apiStub,
	attachToken,
	authMethod,
	callCode,
	expired,
	hasTokenSlot,
	isLocal,
	isObject,
	readToken,
	resolveLaunch,
	slotFor,
	tokenRequest,
	withToken,
	type ApiToken,
	type Call,
} from "../lib/sandbox-call.ts";
import { useCallPaste } from "../lib/use-call-paste.ts";
import { Button } from "./Button.tsx";
import { ClientSelect } from "./ClientSelect.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { EventNameField } from "./EventNameField.tsx";
import { IconButton } from "./IconButton.tsx";
import { CheckIcon, CrossIcon, GlobeIcon, TimelineIcon } from "./icons.tsx";
import { JsonTree } from "./JsonTree.tsx";
import { ParamsEditor } from "./ParamsEditor.tsx";
import { ParamsPreview, useParamsPreview } from "./ParamsPreview.tsx";
import { ScopeOptions } from "./ScopeOptions.tsx";
import { TokenInfo, useTokenExpired } from "./TokenInfo.tsx";
import { Tooltip } from "./Tooltip.tsx";

type Pending =
	| { state: "pending" }
	| { state: "missing-token"; field: string }
	| { state: "done"; result: ExecResult }
	| { state: "cancelled" };

interface SessionToken extends ApiToken {
	clientId: string;
	sessionId: string;
	appId: number;
}

function clientAppId(client?: ClientStatus) {
	const id = Number(client?.appId ?? client?.launchParams?.["vk_app_id"]);
	return Number.isSafeInteger(id) && id > 0 ? id : 0;
}

function resultPanel(result: ExecResult, t: ReturnType<typeof useI18n>["t"]) {
	switch (result.status) {
		case "ok":
			return { tone: "ok" as const, title: t.response, payload: result.payload };
		case "error":
			return { tone: "error" as const, title: t.errorResponse, payload: result.payload };
		case "timeout":
			return {
				tone: "warn" as const,
				title: t.timeout,
				payload: t.timeoutHint,
			};
		case "no-client":
			return {
				tone: "warn" as const,
				title: t.noClient,
				payload: t.noClientHint(shortId(result.clientId)),
			};
		case "forbidden":
			return {
				tone: "warn" as const,
				title: t.forbidden,
				payload: t.forbiddenHint(shortId(result.clientId)),
			};
	}
}

function TokenForm({
	initial,
	local,
	pending,
	acquire,
}: {
	initial?: string;
	local: boolean;
	pending: boolean;
	acquire: (scope: string) => void;
}) {
	const { t } = useI18n();
	const [scope, setScope] = useState(initial ?? "");
	return (
		<div className="flex w-full flex-wrap items-center gap-2">
			<input
				data-testid="token-scope"
				aria-label={t.tokenScope}
				list="execute-scopes"
				placeholder="scope"
				value={scope}
				onChange={event => setScope(event.target.value)}
				className="h-8 min-w-20 flex-1 rounded-md border border-neutral-200 px-2 font-mono text-neutral-800 dark:border-neutral-800 dark:text-neutral-200"
			/>
			<ScopeOptions id="execute-scopes" value={scope} />
			<Button
				data-testid={local ? "get-ok-token" : "get-token"}
				size="md"
				disabled={pending}
				onClick={() => acquire(scope)}
			>
				{local ? t.getOkToken : t.getToken}
			</Button>
		</div>
	);
}

export interface Replay {
	draft: ExecuteDraft;
	sessionId: string;
}

/** Both sections stay mounted. Opening a capture interrupts the previous
 * wait and focuses the editor, without replacing the user's stored draft. */
export function useRequestReplay(select: (section: "execute") => void) {
	const editor = useRef<(request: Replay) => void>(null);
	const edit = useCallback(
		(request: Replay) => {
			editor.current?.(request);
			select("execute");
		},
		[select],
	);
	return { editor, edit };
}

export function Execute({
	ref,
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
	ref?: Ref<(request: Replay) => void>;
	clients: ClientStatus[];
	events: WireEvent[];
	execute: (
		clientId: string,
		name: string,
		params: Record<string, unknown> | undefined,
		sessionId?: string,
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
	const { t, locale } = useI18n();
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
	const [replay, setReplay] = useState<Replay>();
	const form = replay?.draft ?? draft ?? ownDraft;
	const setForm = (next: ExecuteDraft): void => {
		if (replay) {
			setReplay({ ...replay, draft: next });
		} else if (draft !== undefined) {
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
	// Never silently replay a capture on another device or a reloaded page.
	const stale =
		replay &&
		!clients.some(
			c =>
				c.clientId === target &&
				c.sessionId === replay.sessionId &&
				(!fixedClientId || fixedClientId === target),
		);
	const activeTarget = replay
		? stale
			? ""
			: target
		: (fixedClientId ?? resolveExecuteTarget(clients, target, form.targetUrl));
	const client = clients.find(item => item.clientId === activeTarget);
	const appId = clientAppId(client);
	// ExecuteDraft is persisted and replicated by some consumers. Only the
	// placeholder belongs there; credentials live in this panel's memory.
	const [tokens, setTokens] = useState<SessionToken[]>([]);
	const live = tokens.filter(item =>
		clients.some(
			c =>
				c.clientId === item.clientId &&
				c.sessionId === item.sessionId &&
				clientAppId(c) === item.appId,
		),
	);
	if (live.length !== tokens.length) {
		setTokens(live);
	}
	const latest = useRef({ form, client });
	useLayoutEffect(() => {
		latest.current = { form, client };
	});
	const [pending, setPending] = useState<Pending>();
	// Identifies the in-flight execute: Cancel bumps it, so the abandoned
	// call's late settlement (real result or the store's 60s timeout) finds
	// a stale token and is ignored.
	const pendingTokenRef = useRef(0);
	const editor = useRef<HTMLElement>(null);
	const focusOnOpen = useRef(false);
	const openDraft = useCallback((request?: Replay) => {
		pendingTokenRef.current++;
		focusOnOpen.current = true;
		setPending(undefined);
		setReplay(request);
	}, []);
	// The section is display:none until the navigation commits.
	useLayoutEffect(() => {
		if (focusOnOpen.current && editor.current) {
			focusOnOpen.current = false;
			editor.current.scrollTop = 0;
			editor.current.focus();
		}
	});
	useImperativeHandle(ref, () => openDraft, [openDraft]);

	const pickTarget = (next: string) => {
		if (replay) {
			const selected = clients.find(c => c.clientId === next);
			if (selected) {
				setReplay({ draft: { ...form, target: next }, sessionId: selected.sessionId });
			}
			return;
		}
		setForm({
			...form,
			target: next,
			targetUrl: clients.find(client => client.clientId === next)?.url,
		});
	};

	const pickName = (next: string) => {
		const stub =
			next.trim() === apiMethod
				? apiStub()
				: next.trim() === authMethod && appId
					? { app_id: appId, scope: "" }
					: paramsStub?.(next.trim());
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

	const { params, paramsError } = useMemo(() => {
		const text = paramsText.trim();
		if (text === "") {
			return {};
		}
		try {
			const parsed: unknown = JSON.parse(text);
			// The wire contract is a params OBJECT. Arrays and scalars would
			// only die later at the werpc zod boundary, as a generic error.
			if (!isObject(parsed)) {
				return { paramsError: t.objectRequired };
			}
			return { params: parsed };
		} catch (error) {
			return { paramsError: error instanceof Error ? error.message : t.invalidJson };
		}
	}, [paramsText, t]);

	const call = { name: name.trim(), params: params ?? {} };
	const variables = useMemo(
		() =>
			params && paramsText.includes("{{")
				? resolveLaunch(params, {
						...client?.launchParams,
						...(appId && { vk_app_id: String(appId) }),
					})
				: undefined,
		[params, paramsText, client?.launchParams, appId],
	);
	const missingLaunch = variables?.missing.join(", ");
	const api = apiParams(call);
	const bridgeUrl = bridgeDocs(call.name);
	const docs = apiDocs(call);
	const local = isLocal(call);
	const session = live.find(item => item.clientId === activeTarget && item.local === local);
	const tokenExpired = useTokenExpired(session);
	const linked = hasTokenSlot(call);
	const preview = useParamsPreview(
		name,
		paramsText,
		!!call.name && (!!variables?.used || linked),
	);
	const missingToken =
		linked && (!session || tokenExpired || api?.["access_token"] !== slotFor(call));
	function load(request: Call) {
		setForm({
			...form,
			name: request.name,
			paramsText: JSON.stringify(request.params, null, 2),
			lastAutoFill: undefined,
		});
	}
	const send = async (scope?: string) => {
		const acquire = scope !== undefined;
		if (
			!activeTarget ||
			!call.name ||
			paramsError ||
			(!acquire && (missingLaunch || missingToken || (linked && expired(session))))
		) {
			return;
		}
		const outgoing = variables?.used ? { ...call, params: variables.params } : call;
		const request = acquire
			? tokenRequest(appId, scope, local)
			: linked && session
				? withToken(outgoing, session.value)
				: { name: call.name, params: variables?.params ?? params };
		const token = ++pendingTokenRef.current;
		setPending({ state: "pending" });
		try {
			const auth = request.name === authMethod;
			const result =
				replay || auth || linked || variables?.used
					? await execute(activeTarget, request.name, request.params, client?.sessionId)
					: await execute(activeTarget, request.name, request.params);
			if (pendingTokenRef.current !== token) {
				return;
			}
			if (auth && result.status === "ok") {
				const credential = readToken(
					{ name: request.name, params: request.params ?? {} },
					result.payload,
					appId,
				);
				const current = latest.current;
				if (
					client &&
					credential &&
					current.client?.clientId === activeTarget &&
					current.client.sessionId === client.sessionId &&
					clientAppId(current.client) === appId
				) {
					const next = {
						clientId: activeTarget,
						sessionId: client.sessionId,
						appId,
						...credential,
					};
					setTokens(items => [
						...items.filter(
							item => item.clientId !== activeTarget || item.local !== local,
						),
						next,
					]);
					if (
						acquire &&
						current.form === form &&
						(!session || linked || !api?.["access_token"])
					) {
						load(attachToken(call));
					}
				}
				setPending(
					acquire && !credential
						? {
								state: "missing-token",
								field: local ? "local_access_token" : "access_token",
							}
						: {
								state: "done",
								result: {
									status: "ok",
									payload: redactPayload(result.payload, "clipboard"),
								},
							},
				);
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
	const requestToken = (
		<TokenForm
			key={JSON.stringify([activeTarget, client?.sessionId, local, session?.scope])}
			initial={session?.scope}
			local={local}
			pending={pending?.state === "pending"}
			acquire={scope => void send(scope)}
		/>
	);

	return (
		<section
			ref={editor}
			tabIndex={-1}
			className="scroll-area min-h-0 min-w-0 flex-1 overflow-y-auto p-4 sm:p-6"
			aria-label={t.execute}
		>
			<div className="mx-auto flex max-w-xl flex-col gap-4">
				{replay && (
					<div className="flex flex-wrap items-center justify-between gap-2 text-xs">
						<span className="font-medium">{t.editResend}</span>
						<Button data-testid="back-to-draft" onClick={() => openDraft()}>
							{t.back}
						</Button>
						{stale && (
							<span
								role="status"
								className="basis-full text-amber-700 dark:text-amber-400"
							>
								{t.sessionEnded}{" "}
								{fixedClientId || !clients.length ? t.openRequest : t.selectTarget}
							</span>
						)}
					</div>
				)}
				{clients.length === 0 ? (
					(emptyState ?? (
						<p className="rounded-lg border border-neutral-200 bg-white p-4 text-xs leading-relaxed text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
							{t.executeEmpty}
						</p>
					))
				) : (
					<>
						{!fixedClientId && (
							<div className="flex flex-col gap-1.5">
								<span className="text-xs font-medium text-neutral-500">
									{t.target}
								</span>
								<ClientSelect
									className="w-full"
									ariaLabel={t.target}
									clients={clients}
									value={activeTarget}
									onValueChange={pickTarget}
								/>
							</div>
						)}

						<div className="flex flex-col gap-1.5" onPaste={onPaste}>
							<div className="flex h-6 items-center gap-1 text-xs font-medium text-neutral-500">
								<label htmlFor="execute-event">{t.event}</label>
								{bridgeUrl && (
									<Tooltip content={t.bridgeDocs}>
										<a
											className="grid size-6 place-items-center rounded hover:bg-neutral-500/10"
											aria-label={t.bridgeDocs}
											href={bridgeUrl}
											target="_blank"
											rel="noreferrer"
										>
											<GlobeIcon width={14} height={14} />
										</a>
									</Tooltip>
								)}
							</div>
							<EventNameField
								id="execute-event"
								events={knownNames}
								value={name}
								onValueChange={pickName}
								placeholder={t.eventPlaceholder}
								ariaLabel={t.event}
							/>
						</div>

						<div
							className="flex flex-col gap-1.5"
							onPaste={preview.active ? undefined : onPaste}
						>
							{invalidPaste && (
								<span role="status" className="text-xs text-red-500">
									{t.invalidPaste}
								</span>
							)}
							<div className="flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-500">
								{preview.available ? (
									<div
										role="group"
										aria-label={t.parameterView}
										className="flex shrink-0 rounded-md border border-neutral-200 p-0.5 dark:border-neutral-800"
									>
										{(["params", "preview"] as const).map(view => {
											const show = view === "preview";
											return (
												<button
													type="button"
													key={view}
													data-testid={view}
													aria-pressed={preview.active === show}
													onClick={() => preview.toggle(show)}
													className="h-6 rounded-[4px] px-2 aria-pressed:bg-neutral-800 aria-pressed:text-white dark:aria-pressed:bg-neutral-100 dark:aria-pressed:text-neutral-900"
												>
													{t[view]}
												</button>
											);
										})}
									</div>
								) : (
									<label htmlFor="execute-params">{t.params}</label>
								)}
								{docs && (
									<a
										className="flex min-w-0 items-center gap-1 hover:underline"
										aria-label={t.docsFor(docs.method)}
										href={docs.href}
										target="_blank"
										rel="noreferrer"
									>
										<GlobeIcon className="shrink-0" width={14} height={14} />
										<code className="truncate">{docs.method}</code>
									</a>
								)}
								{paramsError && (
									<span className="font-normal text-red-500">{paramsError}</span>
								)}
								<IconButton
									data-testid="format-json"
									className="ml-auto"
									size="sm"
									label={t.format}
									disabled={!!paramsError || preview.active}
									onClick={() =>
										setForm({
											...form,
											paramsText: JSON.stringify(call.params, null, 2),
										})
									}
								>
									<TimelineIcon width={14} height={14} />
								</IconButton>
								<CopyButton
									label={t.copyCode}
									disabled={!name.trim() || !!paramsError}
									text={() => callCode(call, appId, session?.scope)}
								/>
							</div>
							{preview.active && (
								<ParamsPreview
									ru={locale === "ru"}
									original={call.params}
									resolved={variables?.params ?? call.params}
								/>
							)}
							<div hidden={preview.active}>
								<ParamsEditor
									ru={locale === "ru"}
									name={name}
									value={paramsText}
									onChange={text => setForm({ ...form, paramsText: text })}
								>
									{props => (
										<textarea
											{...props}
											id="execute-params"
											aria-label={t.params}
											className="scroll-area rounded-md border border-neutral-200 bg-white p-2.5 font-mono text-xs leading-relaxed dark:border-neutral-800 dark:bg-neutral-900"
										/>
									)}
								</ParamsEditor>
							</div>
							{missingLaunch && (
								<span role="status" className="text-xs text-red-500">
									{t.missingLaunch} {missingLaunch}
								</span>
							)}
							{(api || (call.name === authMethod && session)) && (
								<div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500">
									{session ? (
										<>
											{tokenExpired ? null : linked && !missingToken ? (
												<span className="text-emerald-700 dark:text-emerald-400">
													{local ? t.okAttached : t.attached}
												</span>
											) : (
												<Button onClick={() => load(attachToken(call))}>
													{api ? t.useToken : t.callWithToken}
												</Button>
											)}
											<Button
												data-testid="forget-token"
												variant="ghost"
												disabled={pending?.state === "pending"}
												onClick={() => {
													setTokens(items =>
														items.filter(item => item !== session),
													);
													if (linked) {
														load(withToken(call, ""));
													}
												}}
											>
												{t.forget}
											</Button>
											<TokenInfo ru={locale === "ru"} token={session}>
												{api && requestToken}
											</TokenInfo>
										</>
									) : (
										(linked || !api?.["access_token"]) &&
										(appId ? (
											<>
												{requestToken}
												{linked && (
													<span className="basis-full">
														{t.tokenRequired}
													</span>
												)}
											</>
										) : (
											<span>{t.appRequired}</span>
										))
									)}
								</div>
							)}
						</div>

						<div className="flex flex-wrap items-center gap-3">
							<button
								data-testid="send"
								type="button"
								onClick={() => void send()}
								disabled={
									activeTarget === "" ||
									name.trim() === "" ||
									paramsError !== undefined ||
									missingToken ||
									!!missingLaunch ||
									pending?.state === "pending"
								}
								className="h-8 rounded-md bg-neutral-900 px-4 text-sm font-medium text-white hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-neutral-100 dark:text-neutral-900 dark:hover:bg-neutral-300"
							>
								{pending?.state === "pending" ? t.sending : t.send}
							</button>
							{pending?.state === "pending" && (
								<button
									data-testid="cancel"
									type="button"
									onClick={cancel}
									className="h-8 rounded-md border border-neutral-200 px-3 text-sm font-medium text-neutral-600 hover:bg-neutral-100 dark:border-neutral-800 dark:text-neutral-300 dark:hover:bg-neutral-800"
								>
									{t.cancel}
								</button>
							)}
							<span className="text-[11px] text-neutral-400">{t.logHint}</span>
						</div>

						{pending?.state === "cancelled" && (
							<div
								className="rounded-lg border border-neutral-200 bg-neutral-500/[0.04] p-3 dark:border-neutral-800"
								role="status"
							>
								<p className="text-xs font-medium text-neutral-700 dark:text-neutral-200">
									{t.cancelled}
								</p>
								<p className="mt-1 text-[11px] leading-relaxed text-neutral-500 dark:text-neutral-400">
									{t.cancelHint}
								</p>
							</div>
						)}

						{(pending?.state === "done" || pending?.state === "missing-token") &&
							(() => {
								const panel = resultPanel(
									pending.state === "done"
										? pending.result
										: { status: "error", payload: t.noToken(pending.field) },
									t,
								);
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
											<JsonTree
												ru={locale === "ru"}
												value={panel.payload ?? null}
											/>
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
