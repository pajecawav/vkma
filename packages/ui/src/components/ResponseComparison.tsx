import type { ClientInfo, WireEvent } from "@vkma.dev/protocol";
import { useMemo, useState } from "react";
import { useI18n } from "../i18n.tsx";
import { formatTime, platformLabel, shortId } from "../lib/format.ts";
import { diffResponses } from "../lib/response-diff.ts";
import { ClientDot } from "./ClientDot.tsx";
import { IconButton } from "./IconButton.tsx";
import { CrossIcon } from "./icons.tsx";
import { Tooltip } from "./Tooltip.tsx";

export interface SelectedResponse {
	event: WireEvent;
	method: string;
}

function Source({ event, clients }: { event: WireEvent; clients: ClientInfo[] }) {
	const { locale } = useI18n();
	const client = clients.find(item => item.clientId === event.clientId);
	return (
		<div className="flex flex-wrap items-center gap-x-1.5 text-xs font-medium">
			<ClientDot clientId={event.clientId} />
			{client && platformLabel(client.platform, locale)}
			<code>{shortId(event.clientId)}</code>
			<time className="font-mono text-[11px] font-normal text-neutral-500 dark:text-neutral-400">
				{formatTime(event.ts)}
			</time>
		</div>
	);
}

export function ResponseComparison({
	first,
	second,
	clients,
	close,
}: {
	first: SelectedResponse;
	second?: SelectedResponse;
	clients: ClientInfo[];
	close: () => void;
}) {
	const { t } = useI18n();
	const [onlyChanges, setOnlyChanges] = useState(true);
	const left = first.event.payload;
	const right = second?.event.payload;
	const ready = !!second;
	const diff = useMemo(
		() => (ready ? diffResponses(left, right, !onlyChanges) : undefined),
		[left, right, ready, onlyChanges],
	);
	const title =
		first.method === second?.method || !second
			? first.method
			: `${first.method} / ${second.method}`;

	return (
		<section
			data-testid="comparison"
			aria-label={t.comparison}
			className="flex max-h-[42dvh] shrink-0 flex-col border-b border-neutral-200 bg-white text-xs dark:border-neutral-800 dark:bg-neutral-900"
		>
			<div className="flex items-center gap-2 px-3 py-1">
				<Tooltip content={title} variant="code">
					<code className="min-w-0 flex-1 truncate">{title}</code>
				</Tooltip>
				{second && (
					<label className="flex shrink-0 cursor-pointer items-center gap-1.5">
						<input
							type="checkbox"
							checked={onlyChanges}
							onChange={e => setOnlyChanges(e.target.checked)}
							className="accent-neutral-800 dark:accent-neutral-200"
						/>
						{t.onlyDiff}
					</label>
				)}
				<IconButton label={t.closeDiff} onClick={close}>
					<CrossIcon width={14} height={14} />
				</IconButton>
			</div>
			{!second ? (
				<div
					role="status"
					className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 pb-2"
				>
					<Source event={first.event} clients={clients} />
					<span>{t.compareHint}</span>
				</div>
			) : (
				<div className="scroll-area min-h-0 overflow-y-auto">
					<table className="w-full table-fixed text-left [overflow-wrap:anywhere]">
						<thead className="sticky top-0 bg-neutral-50 dark:bg-neutral-950">
							<tr>
								<th className="px-3 py-2 font-medium">{t.path}</th>
								{[first, second].map(({ event, method }) => (
									<th
										key={`${event.runId}:${event.clientId}:${event.seq}`}
										className="px-2 py-2 font-normal align-top"
									>
										<Source event={event} clients={clients} />
										{first.method !== second.method && <code>{method}</code>}
									</th>
								))}
							</tr>
						</thead>
						<tbody className="font-mono text-[11px] @sm:text-xs">
							{diff?.changes.map(({ path, before, after, hiddenChange }) => {
								if (hiddenChange) {
									return (
										<tr
											key={path}
											className="border-t border-neutral-100 dark:border-neutral-800"
										>
											<th scope="row" className="px-3 py-1.5 font-normal">
												{path}
											</th>
											<td colSpan={2} className="px-2 py-1.5 font-sans">
												{t.hiddenChange}
											</td>
										</tr>
									);
								}
								const a = JSON.stringify(before);
								const b = JSON.stringify(after);
								return (
									<tr
										key={path}
										className="border-t border-neutral-100 align-top dark:border-neutral-800"
									>
										<th scope="row" className="px-3 py-1.5 font-normal">
											{path}
										</th>
										<td
											className={`px-2 py-1.5 ${a !== b ? "bg-red-500/10" : ""}`}
										>
											{a ?? <em>{t.absent}</em>}
										</td>
										<td
											className={`px-2 py-1.5 ${a !== b ? "bg-emerald-500/10" : ""}`}
										>
											{b ?? <em>{t.absent}</em>}
										</td>
									</tr>
								);
							})}
						</tbody>
					</table>
					{!diff?.changes.length && (
						<p role="status" className="px-3 py-3">
							{t.noDiff}
						</p>
					)}
					<p className="px-3 py-1.5 text-[11px] text-neutral-500 dark:text-neutral-400">
						{diff?.truncated && `${t.truncated} `}
						{t.maskHint}
					</p>
				</div>
			)}
		</section>
	);
}
