import { Popover } from "@base-ui/react/popover";
import type { ClientInfo, WireEvent } from "@vkma.dev/protocol";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { useI18n } from "../i18n.tsx";
import {
	ignoreName,
	type IgnoredEventsSettings,
	resolveIgnoredNames,
} from "../lib/ignored-events.ts";
import { compileNameFilter } from "../lib/name-filter.ts";
import { type TimelineGroup, timelineJson } from "../lib/timeline-copy.ts";
import { timelineSearch } from "../lib/timeline-search.ts";
import { ClientSelect } from "./ClientSelect.tsx";
import { CopyButton } from "./CopyButton.tsx";
import { RequestGroup, EventRow } from "./EventRow.tsx";
import type { Replay } from "./Execute.tsx";
import { IconButton } from "./IconButton.tsx";
import {
	ClockIcon,
	EyeOffIcon,
	PauseIcon,
	PlayIcon,
	Settings2Icon,
	TrashIcon,
	WarningIcon,
} from "./icons.tsx";
import { IgnoredEventsEditor } from "./IgnoredEventsEditor.tsx";
import { ResponseComparison } from "./ResponseComparison.tsx";
import { Tooltip } from "./Tooltip.tsx";

type EventFilter = "all" | "requests" | "events" | "errors" | "unanswered";

type ResponseRef = Pick<WireEvent, "clientId" | "runId" | "seq"> & { method: string };

function lookup(events: WireEvent[], ref?: ResponseRef) {
	if (!ref) {
		return;
	}
	const event = events.find(
		e =>
			e.runId === ref.runId &&
			e.clientId === ref.clientId &&
			e.seq === ref.seq &&
			e.kind === "response",
	);
	return event && { event, method: ref.method };
}

const FILTER_TABS: { id: EventFilter; icon?: ReactNode }[] = [
	{ id: "all" },
	{ id: "requests" },
	{ id: "events" },
	{ id: "errors", icon: <WarningIcon width={14} height={14} /> },
	{ id: "unanswered", icon: <ClockIcon width={14} height={14} /> },
];

/** Everything the timeline needs to run the ignored-events feature. The
 * consumer owns the storage (localStorage / chrome.storage) and hands in
 * the settings plus a persister; the pool feeds the editor's suggestions. */
export interface IgnoredEventsControl {
	settings: IgnoredEventsSettings;
	onChange: (next: IgnoredEventsSettings) => void;
	/** Catalogue names for the editor's add field (methods + receive events). */
	suggestions: readonly string[];
}

/**
 * Streams flat tap events into display units: a send opens a request group
 * that the next matching response (same client, same tap id) joins;
 * anything else stands alone as an event row.
 */
function buildGroups(events: WireEvent[], filter: EventFilter): TimelineGroup[] {
	const pendingResponses = new Map<string, TimelineGroup>();
	const groups: TimelineGroup[] = [];

	for (const event of events) {
		if (event.kind === "send") {
			const group = { head: event };
			groups.push(group);
			pendingResponses.set(`${event.clientId}:${event.id}`, group);
			continue;
		}
		if (event.kind === "response") {
			const key = `${event.clientId}:${event.reqId}`;
			const group = pendingResponses.get(key);
			if (group !== undefined) {
				group.response = event;
				pendingResponses.delete(key);
				continue;
			}
			// unpaired response: show it as its own row
			groups.push({ head: event });
			continue;
		}
		groups.push({ head: event });
	}

	if (filter === "requests") {
		return groups.filter(group => group.head.kind === "send");
	}
	if (filter === "events") {
		return groups.filter(group => group.head.kind === "event");
	}
	if (filter === "errors") {
		return groups.filter(({ head, response }) => (response ?? head).ok === false);
	}
	if (filter === "unanswered") {
		return groups.filter(({ head, response }) => head.kind === "send" && !response);
	}
	return groups;
}

export function Timeline({
	events,
	clients,
	hideClient = false,
	emptyStateHint,
	ignoredEvents,
	onEdit,
}: {
	onEdit?: (request: Replay) => void;
	events: WireEvent[];
	clients: ClientInfo[];
	/** Embedded mode: rows always belong to this panel's client. */
	hideClient?: boolean;
	/** Overrides the "nothing yet" hint (surfaces with other capture modes). */
	emptyStateHint?: ReactNode;
	/** Enables the ignored-events eye cluster and the row-level ignore action. */
	ignoredEvents?: IgnoredEventsControl;
}) {
	const { t } = useI18n();
	const [query, setQuery] = useState("");
	const [includeIgnored, setIncludeIgnored] = useState(false);
	const [filter, setFilter] = useState<EventFilter>("all");
	/** `"all"` or a scoped clientId. */
	const [clientFilter, setClientFilter] = useState<string>("all");
	const [paused, setPaused] = useState(false);
	const [anchorSeq, setAnchorSeq] = useState<number | null>(null);
	const [clearSeq, setClearSeq] = useState(0);
	// Look up the pair before filtering by client. A user can pin Android
	// and switch to iOS; ring eviction and session resets still remove rows.
	const [pair, setPair] = useState<ResponseRef[]>([]);
	const first = lookup(events, pair[0]);
	const second = lookup(events, pair[1]);
	if (pair.length && !first) {
		setPair([]);
	} else if (pair.length === 2 && !second) {
		setPair(pair.slice(0, 1));
	}
	const comparison = useMemo(
		() => ({
			first: first?.event,
			second: second?.event,
			select: ({ clientId, runId, seq }: WireEvent, method: string) => {
				const ref = { clientId, runId, seq, method };
				setPair(current => (current[0] ? [current[0], ref] : [ref]));
			},
		}),
		[first?.event, second?.event],
	);

	const maxSeq = events.reduce((max, event) => Math.max(max, event.seq), 0);

	// When paused, freeze the view at the pause point; buffer the rest.
	// The freeze point is a pause-moment snapshot: it can only be taken at
	// the commit, never derived from props in render.
	useEffect(() => {
		if (!paused) {
			// eslint-disable-next-line react/set-state-in-effect
			setAnchorSeq(null);
			return;
		}
		setAnchorSeq(current => current ?? maxSeq);
	}, [paused, maxSeq]);

	const visible = useMemo(() => {
		const base = events.filter(event => event.seq > clearSeq);
		const frozen =
			paused && anchorSeq !== null ? base.filter(event => event.seq <= anchorSeq) : base;
		return clientFilter === "all"
			? frozen
			: frozen.filter(event => event.clientId === clientFilter);
	}, [events, clearSeq, paused, anchorSeq, clientFilter]);

	// The effective hide set, resolved from the settings slice only:
	// `onChange` lives on the same object and must never reshape the memo.
	const settings = ignoredEvents?.settings;
	const ignoredSet = useMemo(
		() =>
			settings !== undefined && settings.enabled ? resolveIgnoredNames(settings) : undefined,
		[settings],
	);

	const ignoreRow =
		ignoredEvents &&
		((name: string) => {
			ignoredEvents.onChange(ignoreName(ignoredEvents.settings, name));
		});

	const { groups, hiddenCount } = useMemo(() => {
		// Match after pairing: even an exact method or response search keeps
		// both halves together, and ignored requests never leak orphan replies.
		const matches = timelineSearch(query, compileNameFilter(query));
		let hiddenCount = 0;
		const searching = !!query.trim();
		const groups = buildGroups(visible, filter).filter(({ head, response }) => {
			if (!matches(head) && !(response && matches(response))) {
				return false;
			}
			if (!ignoredSet?.has(head.name.toLowerCase())) {
				return true;
			}
			if (searching) {
				hiddenCount++;
			}
			return searching && includeIgnored;
		});
		return { groups, hiddenCount };
	}, [visible, filter, ignoredSet, query, includeIgnored]);

	// Newest first: the ledger opens on the latest traffic. The scroll
	// container starts at the top, so no follow-the-bottom logic is needed.
	const ordered = useMemo(() => groups.toReversed(), [groups]);

	const buffered =
		paused && anchorSeq !== null
			? events.filter(event => event.seq > anchorSeq && event.seq > clearSeq).length
			: 0;

	const initialMaxSeq = useRef<number | null>(null);
	// eslint-disable-next-line react/refs
	if (initialMaxSeq.current === null && events.length > 0) {
		// the ledger is set-once (first-paint baseline) by design
		// eslint-disable-next-line react/refs
		initialMaxSeq.current = maxSeq;
	}
	// render-read of the set-once ledger is deliberate: it is the freeze
	// baseline — groups with seq above it animate, the initial ones do not
	// eslint-disable-next-line react/refs
	const animateFloor: number | null = initialMaxSeq.current;

	const empty =
		ordered.length === 0 &&
		filter === "all" &&
		clientFilter === "all" &&
		query === "" &&
		buffered === 0 &&
		// "Waiting" only when nothing is actually being filtered away: an
		// empty buffer or an inactive filter. Otherwise, the match-miss.
		(events.length === 0 || ignoredSet === undefined);

	// The filter chrome renders twice: a single row for wide containers and
	// a stacked variant for narrow ones. Container queries pick the visible
	// copy; display:none keeps the hidden one out of the a11y tree.
	// A single row is only used where it fits at natural sizes — the search
	// never shrinks below its placeholder. Budget ~591px for search (160),
	// tabs (~227), five actions (156), gaps and padding (48), plus up to
	// 184px with a client selector. Stack below 672 / 896px respectively.
	// The select also stays rendered while a non-`all` filter is active
	// even with a single client left. Otherwise the filter would pin the
	// feed to a departed client with no control to reset it.
	const showClientFilter = !hideClient && (clients.length > 1 || clientFilter !== "all");
	const search = (className: string) => (
		<Tooltip content={t.searchHelp} variant="description">
			<input
				type="search"
				value={query}
				onChange={event => {
					setQuery(event.target.value);
					if (!event.target.value.trim()) {
						setIncludeIgnored(false);
					}
				}}
				placeholder={t.search}
				aria-label={t.searchLabel}
				className={`h-7 rounded-md border border-neutral-200 bg-white px-2.5 text-xs text-neutral-800 placeholder:text-neutral-400 focus:border-neutral-400 dark:border-neutral-800 dark:bg-neutral-900 dark:text-neutral-200 dark:placeholder:text-neutral-500 ${className}`}
			/>
		</Tooltip>
	);
	const clientSelect = (className: string) => (
		<Tooltip content={t.filterClient}>
			<ClientSelect
				size="sm"
				className={className}
				ariaLabel={t.client}
				clients={clients}
				value={clientFilter}
				onValueChange={setClientFilter}
				allValue={{ value: "all", label: t.allClients }}
			/>
		</Tooltip>
	);
	const tabs = (
		<div
			className="flex h-7 shrink-0 items-center rounded-md border border-neutral-200 p-0.5 dark:border-neutral-800"
			role="tablist"
			aria-label={t.eventType}
		>
			{FILTER_TABS.map(tab => (
				<Tooltip key={tab.id} content={t[tab.id]} disabled={!tab.icon}>
					<button
						type="button"
						role="tab"
						aria-label={t[tab.id]}
						data-testid={`filter-${tab.id}`}
						aria-selected={filter === tab.id}
						onClick={() => setFilter(tab.id)}
						className={`grid h-6 place-items-center rounded-[4px] text-xs font-medium ${tab.icon ? "w-7" : "px-1.5 @sm:px-2.5"} ${
							filter === tab.id
								? "bg-neutral-800 text-white dark:bg-neutral-100 dark:text-neutral-900"
								: "text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200"
						}`}
					>
						{tab.icon ?? t[tab.id]}
					</button>
				</Tooltip>
			))}
		</div>
	);
	const actions = (
		<div className="ml-auto flex shrink-0 items-center gap-1">
			{ignoredEvents && (
				<>
					<IconButton
						label={ignoredEvents.settings.enabled ? t.showIgnored : t.hideIgnored}
						active={ignoredEvents.settings.enabled}
						onClick={() =>
							ignoredEvents.onChange({
								...ignoredEvents.settings,
								enabled: !ignoredEvents.settings.enabled,
							})
						}
					>
						<EyeOffIcon width={14} height={14} />
					</IconButton>
					<Popover.Root>
						<Popover.Trigger
							render={
								<IconButton label={t.editIgnored}>
									<Settings2Icon width={14} height={14} />
								</IconButton>
							}
						/>
						<Popover.Portal>
							<Popover.Positioner
								align="end"
								sideOffset={6}
								collisionPadding={8}
								className="z-50"
							>
								<Popover.Popup className="z-50 rounded-lg bg-white shadow-lg ring-1 ring-neutral-200 outline-none transition-[opacity,scale] duration-150 ease-[cubic-bezier(0.2,0,0,1)] motion-reduce:transition-none dark:bg-neutral-900 dark:ring-neutral-800 data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0 [transform-origin:var(--transform-origin)]">
									<Popover.Title className="sr-only">{t.ignored}</Popover.Title>
									<IgnoredEventsEditor
										settings={ignoredEvents.settings}
										onChange={ignoredEvents.onChange}
										suggestions={ignoredEvents.suggestions}
									/>
								</Popover.Popup>
							</Popover.Positioner>
						</Popover.Portal>
					</Popover.Root>
				</>
			)}
			{/* One control for both pause states: while events buffer, the
			    count rides on the button. A separate "N new — resume" button
			    once lived here and was the widest thing in the row. */}
			<IconButton
				data-testid={paused ? "resume" : "pause"}
				label={paused && buffered > 0 ? t.buffered(buffered) : paused ? t.resume : t.pause}
				onClick={() => setPaused(value => !value)}
				active={paused || undefined}
				badge={paused && buffered > 0 ? buffered : undefined}
			>
				{paused ? (
					<PlayIcon width={14} height={14} />
				) : (
					<PauseIcon width={14} height={14} />
				)}
			</IconButton>
			<CopyButton
				data-testid="copy-log"
				size="md"
				label={t.copyLog}
				text={() => timelineJson(ordered)}
				disabled={ordered.length === 0}
				className="disabled:pointer-events-none disabled:opacity-40"
			/>
			<IconButton
				data-testid="clear-log"
				label={t.clearLog}
				onClick={() => {
					setPair([]);
					setClearSeq(maxSeq);
				}}
			>
				<TrashIcon width={14} height={14} />
			</IconButton>
		</div>
	);

	return (
		<section
			className="@container flex min-h-0 min-w-0 flex-1 flex-col"
			aria-label={t.timeline}
		>
			<div
				className={`hidden h-11 shrink-0 items-center gap-2 border-b border-neutral-200 px-3 dark:border-neutral-800 ${
					showClientFilter ? "@4xl:flex" : "@2xl:flex"
				}`}
			>
				{search("min-w-40 max-w-56 flex-1")}
				{showClientFilter && clientSelect("max-w-44")}
				{tabs}
				{actions}
			</div>
			<div
				className={`flex shrink-0 flex-col gap-1.5 border-b border-neutral-200 px-2 py-1.5 dark:border-neutral-800 ${
					showClientFilter ? "@4xl:hidden" : "@2xl:hidden"
				}`}
			>
				<div className="flex items-center gap-2">
					{search("min-w-0 flex-1")}
					{actions}
				</div>
				<div className="flex min-w-0 items-center justify-between gap-2">
					{showClientFilter && clientSelect("max-w-40")}
					{tabs}
				</div>
			</div>

			{(hiddenCount > 0 || (includeIgnored && ignoredSet)) && (
				<div className="flex items-center gap-2 px-3 py-1 text-xs">
					{!includeIgnored && <span>{t.hiddenMatches(hiddenCount)}</span>}
					<button
						type="button"
						className="min-h-7 underline underline-offset-2"
						onClick={() => setIncludeIgnored(!includeIgnored)}
					>
						{includeIgnored ? t.hideMatches : t.showMatches}
					</button>
				</div>
			)}
			{first && (
				<ResponseComparison
					first={first}
					second={second}
					clients={clients}
					close={() => setPair([])}
				/>
			)}
			<div className="scroll-area relative min-h-0 flex-1 divide-y divide-neutral-100 overflow-y-auto overflow-x-hidden dark:divide-neutral-800/60">
				{empty ? (
					<div className="flex h-full min-h-48 flex-col items-center justify-center gap-2 px-6 text-center">
						<p className="text-sm font-medium text-neutral-700 dark:text-neutral-300">
							{t.waiting}
						</p>
						<p className="max-w-64 text-xs leading-relaxed text-neutral-500 dark:text-neutral-400">
							{emptyStateHint ?? (
								<>
									{t.waitingHint}{" "}
									<code className="font-mono">@vkma.dev/bridge</code>.
								</>
							)}
						</p>
					</div>
				) : groups.length === 0 && !hiddenCount ? (
					<p className="px-4 py-8 text-center text-xs text-neutral-500 dark:text-neutral-400">
						{t.noMatch}
					</p>
				) : (
					// the ref-derived freeze baseline flows in via animateFloor
					// eslint-disable-next-line react/refs
					ordered.map(group => (
						<div
							key={`${group.head.runId}:${group.head.clientId}:${group.head.seq}`}
							className="py-0.5"
						>
							{group.head.kind === "send" ? (
								<RequestGroup
									comparison={comparison}
									onEdit={onEdit}
									request={group.head}
									response={group.response}
									clients={clients}
									hideClient={hideClient}
									onIgnore={ignoreRow}
									animate={animateFloor !== null && group.head.seq > animateFloor}
								/>
							) : (
								<EventRow
									comparison={comparison}
									event={group.head}
									clients={clients}
									hideClient={hideClient}
									onIgnore={ignoreRow}
									animate={animateFloor !== null && group.head.seq > animateFloor}
								/>
							)}
						</div>
					))
				)}
			</div>
		</section>
	);
}
