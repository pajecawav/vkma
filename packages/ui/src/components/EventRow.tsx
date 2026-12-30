import { redactPayload, type ClientInfo, type WireEvent } from "@vkma.dev/protocol";
import { memo, useMemo, useState } from "react";
import { useI18n } from "../i18n.tsx";
import { clientColor } from "../lib/colors.ts";
import { formatDuration, formatPayloadPreview, formatTime, shortId } from "../lib/format.ts";
import { replayActions } from "../lib/sandbox-call.ts";
import { scrubUrl } from "../lib/sensitive.ts";
import { apiSummary } from "../lib/timeline-search.ts";
import { ClientDot } from "./ClientDot.tsx";
import { CopyButton } from "./CopyButton.tsx";
import type { Replay } from "./Execute.tsx";
import { ExternalIconLink, IconButton } from "./IconButton.tsx";
import {
	ArrowOutIcon,
	CheckIcon,
	CrossIcon,
	DiamondIcon,
	EditIcon,
	ExternalLinkIcon,
	EyeOffIcon,
} from "./icons.tsx";
import { Initiator } from "./Initiator.tsx";
import { JsonTree } from "./JsonTree.tsx";
import { Tooltip } from "./Tooltip.tsx";

function ClientBadge({ clientId, clients }: { clientId: string; clients: ClientInfo[] }) {
	const { t } = useI18n();
	const client = clients.find(c => c.clientId === clientId);
	return (
		<Tooltip
			content={`${shortId(clientId)} · ${client ? scrubUrl(client.url) : t.clientDisconnected}`}
			variant="code"
			delay={600}
		>
			<span
				className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] leading-none ${clientColor(clientId).text}`}
			>
				<ClientDot clientId={clientId} />
				<span className="sr-only @sm:not-sr-only">{shortId(clientId)}</span>
			</span>
		</Tooltip>
	);
}

/** Remote ts is foreign input: an out-of-range value must degrade to an
 * absent attribute, never throw `RangeError: Invalid time value` through
 * the render (one hostile row would unmount the whole panel tree). */
const ISO_MAX = 8.64e15;
const isoDateTime = (ts: number): string | undefined =>
	Number.isFinite(ts) && Math.abs(ts) <= ISO_MAX ? new Date(ts).toISOString() : undefined;

/** Expand-panel buttons sit inside the row's toggle <button>, so a click
 * must not also flip the row. */
const stopEvent = (run: () => void) => (event: React.MouseEvent) => {
	event.stopPropagation();
	run();
};

/** Small type chip: → request, ↳ response, ◇ event. Lives in every
 * timeline row, so its hint waits longer than the shared 200ms. The
 * pointer sweeps whole stacks of these in one move. */
function KindChip({ kind, title }: { kind: "request" | "response" | "event"; title: string }) {
	return (
		<Tooltip content={title} delay={600}>
			<span className="grid size-4 shrink-0 place-items-center rounded-[4px] bg-neutral-800/[0.06] text-neutral-500 dark:bg-neutral-100/10 dark:text-neutral-400">
				{kind === "request" && <ArrowOutIcon width={11} height={11} />}
				{kind === "response" && (
					<svg
						viewBox="0 0 24 24"
						width={11}
						height={11}
						fill="none"
						stroke="currentColor"
						strokeWidth="1.75"
						strokeLinecap="round"
						strokeLinejoin="round"
						aria-hidden="true"
					>
						<path d="M9 15 4 10l5-5" />
						<path d="M4 10h9a7 7 0 0 1 7 7v3" />
					</svg>
				)}
				{kind === "event" && <DiamondIcon width={10} height={10} />}
			</span>
		</Tooltip>
	);
}

interface RowProps {
	comparison?: {
		first?: WireEvent;
		second?: WireEvent;
		select: (event: WireEvent, method: string) => void;
	};
	onEdit?: (request: Replay) => void;
	event: WireEvent;
	clients: ClientInfo[];
	/** Embedded mode: every row belongs to the panel's own client. */
	hideClient?: boolean;
	/** Response-only: the paired request supplies the method and timestamp. */
	request?: WireEvent;
	animate: boolean;
	indent?: boolean;
	/** Adds the row's event name to the ignored set. */
	onIgnore?: (name: string) => void;
}

const EventRow = memo(function Row({
	event,
	clients,
	hideClient,
	request,
	comparison,
	animate,
	indent,
	onEdit,
	onIgnore,
}: RowProps) {
	const { t, locale } = useI18n();
	const [open, setOpen] = useState(false);
	const kind: "request" | "response" | "event" =
		event.kind === "send" ? "request" : event.kind === "response" ? "response" : "event";
	const isError = event.kind === "response" && event.ok === false;
	const isOkResponse = event.kind === "response" && event.ok === true;
	const selected = comparison?.first === event || comparison?.second === event;
	const actions = useMemo(
		() =>
			open && event.kind === "send" ? replayActions(event.name, event.payload) : undefined,
		[open, event],
	);
	const source = actions && clients.find(c => c.clientId === event.clientId);
	const api = apiSummary(event);
	const preview = useMemo(
		() =>
			event.payload === undefined
				? ""
				: formatPayloadPreview(redactPayload(api?.params ?? event.payload, "preview")),
		[api?.params, event.payload],
	);

	return (
		<div data-seq={event.seq} className={`${indent ? "pl-5" : ""} ${animate ? "row-in" : ""}`}>
			<button
				type="button"
				onClick={() => {
					setOpen(value => !value);
				}}
				aria-expanded={open}
				className="group flex h-7 w-full items-center gap-2 px-3 text-left hover:bg-neutral-100/60 dark:hover:bg-neutral-800/40"
			>
				<time
					className="shrink-0 font-mono text-[10px] tabular-nums text-neutral-500 dark:text-neutral-400"
					dateTime={isoDateTime(event.ts)}
				>
					{formatTime(event.ts)}
				</time>
				{!hideClient && <ClientBadge clientId={event.clientId} clients={clients} />}
				<KindChip
					kind={kind}
					title={
						kind === "request"
							? t.requestHint
							: kind === "response"
								? t.responseHint
								: t.eventHint
					}
				/>
				<span
					className={`min-w-0 truncate font-mono text-[13px] ${isError ? "text-red-600 dark:text-red-400" : "text-neutral-800 dark:text-neutral-200"}`}
				>
					{api ? (
						<>
							{api.service}
							<span className="hidden @sm:inline"> API ·</span> {api.method}
						</>
					) : (
						event.name
					)}
				</span>
				{request && (
					<span className="shrink-0 font-mono text-[11px] tabular-nums text-neutral-400 dark:text-neutral-500">
						{formatDuration(request.ts, event.ts, locale)}
					</span>
				)}
				{isOkResponse && (
					<CheckIcon width={12} height={12} className="shrink-0 text-emerald-500" />
				)}
				{isError && <CrossIcon width={12} height={12} className="shrink-0 text-red-500" />}
				<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-neutral-500 dark:text-neutral-400">
					{preview}
				</span>
			</button>
			{/* Replay shares the copy/ignore columns so a 320px panel keeps its JSON width. */}
			{open && (
				<div className="flex items-start gap-1 px-3 pb-2">
					<div className="grid shrink-0 grid-cols-2 gap-x-1">
						<CopyButton
							text={JSON.stringify(event.payload ?? null, null, "\t")}
							label={t.copyJson}
						/>
						{onIgnore && (
							<IconButton
								size="sm"
								label={t.ignoreRow(event.name)}
								onClick={stopEvent(() => onIgnore(event.name))}
							>
								<EyeOffIcon width={13} height={13} />
							</IconButton>
						)}
						{actions && onEdit && source && (
							<IconButton
								size="sm"
								data-testid="edit-resend"
								label={t.editResend}
								onClick={() =>
									onEdit({
										draft: {
											v: 1,
											target: source.clientId,
											name: actions.name,
											paramsText: actions.paramsText,
										},
										sessionId: source.sessionId,
									})
								}
							>
								<EditIcon width={13} height={13} />
							</IconButton>
						)}
						{actions?.sandbox && (
							<ExternalIconLink label={t.openSandbox} href={actions.sandbox}>
								<ExternalLinkIcon width={13} height={13} />
							</ExternalIconLink>
						)}
						{actions && !actions.sandbox && (
							<Tooltip content={t.blockedSandbox(actions.blocked)}>
								<span
									tabIndex={0}
									role="img"
									aria-label={t.blockedSandbox(actions.blocked)}
									className="grid size-6 place-items-center text-neutral-400"
								>
									<ExternalLinkIcon width={13} height={13} />
								</span>
							</Tooltip>
						)}
					</div>
					<div className="min-w-0 flex-1">
						{kind === "request" && event.initiator && (
							<Initiator frames={event.initiator} />
						)}
						{api && (
							<code className="mb-1 block break-all text-xs text-neutral-500">
								{event.name}
							</code>
						)}
						<div className="scroll-area max-h-64 overflow-auto rounded-md border border-neutral-200 bg-white px-2 py-1 text-left dark:border-neutral-800 dark:bg-neutral-900">
							<JsonTree ru={locale === "ru"} value={event.payload} />
						</div>
						{kind === "response" && comparison && (
							<button
								data-testid="compare-response"
								type="button"
								disabled={selected}
								className="min-h-7 text-xs font-medium underline-offset-2 enabled:hover:underline disabled:text-neutral-500"
								onClick={() =>
									comparison.select(
										event,
										request
											? (apiSummary(request)?.label ?? request.name)
											: event.name,
									)
								}
							>
								{selected
									? t.selected
									: comparison.first
										? t.compareSelected
										: t.compare}
							</button>
						)}
					</div>
				</div>
			)}
		</div>
	);
});

export interface RequestGroupProps {
	comparison?: RowProps["comparison"];
	onEdit?: RowProps["onEdit"];
	request: WireEvent;
	response?: WireEvent;
	clients: ClientInfo[];
	hideClient?: boolean;
	animate: boolean;
	/** Adds a row's event name to the ignored set. */
	onIgnore?: (name: string) => void;
}

/** A request and its paired response, rendered as one unit. */
export const RequestGroup = memo(function RequestGroup({
	comparison,
	request,
	response,
	clients,
	hideClient,
	animate,
	onEdit,
	onIgnore,
}: RequestGroupProps) {
	return (
		<div className={animate ? "row-in" : undefined}>
			<EventRow
				event={request}
				clients={clients}
				hideClient={hideClient}
				animate={false}
				onEdit={onEdit}
				onIgnore={onIgnore}
			/>
			{response && (
				<EventRow
					event={response}
					clients={clients}
					hideClient={hideClient}
					request={request}
					comparison={comparison}
					animate={false}
					indent
					onIgnore={onIgnore}
				/>
			)}
		</div>
	);
});

export { EventRow };
