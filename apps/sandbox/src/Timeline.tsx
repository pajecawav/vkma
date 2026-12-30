import { redactPayload } from "@vkma.dev/protocol";
import {
	apiSummary,
	diffResponses,
	formatDuration,
	formatJson,
	formatPayloadPreview,
	formatTime,
	JsonTree,
} from "@vkma.dev/ui";
import {
	Icon16ArrowRightOutline,
	Icon16Dropdown,
	Icon16Chevron,
	Icon20CopyOutline,
	Icon16ArrowUturnLeftOutline,
	Icon16ArrowDownOutline,
	Icon20ViewOutline,
	Icon20HideOutline,
	Icon20Pause,
	Icon20Play,
	Icon20Search,
	Icon20ErrorCircleOutline,
	Icon20MessageClockOutline,
	Icon20DeleteOutline,
} from "@vkontakte/icons";
import {
	Button,
	Flex,
	Input,
	Placeholder,
	SegmentedControl,
	Tappable,
	Title,
} from "@vkontakte/vkui";
import { memo, useCallback, useMemo, useState } from "react";
import type { Call } from "./call";
import { Tool, WrapTool, type TreeWrap } from "./Controls";
import { filterEntries, replayCall, writeClipboard, type Entry, type ReplyFilter } from "./runtime";

interface TimelineProps {
	entries: Entry[];
	treeWrap: TreeWrap;
	clear: () => void;
	edit: (call: Call) => void;
	copy: (text: string) => void;
}

const Row = memo(function Row({
	head,
	reply,
	internal,
	wrap,
	edit,
	copy,
	compare,
	first,
}: Pick<TimelineProps, "edit" | "copy"> &
	Entry & {
		wrap: boolean;
		compare: (reply: NonNullable<Entry["reply"]>) => void;
		first?: number;
	}) {
	const [open, setOpen] = useState(false);
	const request = head.kind === "send";
	const Kind = request ? Icon16ArrowRightOutline : Icon16ArrowDownOutline;
	const Chevron = open ? Icon16Dropdown : Icon16Chevron;
	const call = replayCall(head);
	const payload = call?.params ?? head.payload;
	const api = apiSummary(head);
	return (
		<div className="event" data-open={open}>
			<Tappable
				Component="button"
				className="event-summary"
				aria-expanded={open}
				onClick={() => setOpen(!open)}
			>
				<span className="event-line">
					<Chevron className="muted" />
					<Kind className={request ? "" : "muted"} />
					<code>
						{api ? (
							<>
								{api.service}
								<span className="api-suffix"> API ·</span> {api.method}
							</>
						) : (
							head.name
						)}
					</code>
					{internal && <small>служ.</small>}
					{!open && (
						<span className="preview">
							{formatPayloadPreview(redactPayload(api?.params ?? payload, "preview"))}
						</span>
					)}
					<time>{formatTime(head.ts).slice(0, 8)}</time>
				</span>
				{reply && (
					<span className="event-line response">
						<Icon16ArrowUturnLeftOutline />
						<span className={reply.ok ? "success" : "failure"}>
							{reply.ok ? "OK" : "Ошибка"}
						</span>
						<span>{formatDuration(head.ts, reply.ts)}</span>
						<span className="preview">{reply.name}</span>
					</span>
				)}
			</Tappable>
			{open && (
				<div className="event-body">
					{api && <code className="response-name">{head.name}</code>}
					<div className="json">
						<JsonTree ru write={writeClipboard} value={payload} wrap={wrap} />
					</div>
					{reply && (
						<>
							<code className="response-name">{reply.name}</code>
							<div className="json">
								<JsonTree
									ru
									write={writeClipboard}
									value={reply.payload}
									wrap={wrap}
								/>
							</div>
						</>
					)}
					<Flex>
						{call && (
							<Button mode="tertiary" size="s" onClick={() => edit(call)}>
								В редактор
							</Button>
						)}
						{reply && (
							<Button
								mode="tertiary"
								size="s"
								disabled={first === reply.id}
								onClick={() => compare(reply)}
							>
								{first === reply.id
									? "Выбран"
									: first === undefined
										? "Сравнить ответ"
										: "Сравнить с выбранным"}
							</Button>
						)}
						<Button
							mode="tertiary"
							size="s"
							onClick={() => copy(formatJson(reply ? reply.payload : payload))}
						>
							{reply ? "Копировать ответ" : "Копировать JSON"}
						</Button>
					</Flex>
				</div>
			)}
		</div>
	);
});

export function Timeline({ entries, clear, edit, copy, treeWrap }: TimelineProps) {
	const [pair, setPair] = useState<NonNullable<Entry["reply"]>[]>([]);
	const [first, second] = pair;
	const compare = useCallback(
		(item: NonNullable<Entry["reply"]>) => setPair(first ? [first, item] : [item]),
		[first],
	);
	const diff = useMemo(
		() => first && second && diffResponses(first.payload, second.payload),
		[first, second],
	);
	const [paused, setPaused] = useState<Entry[]>();
	const [query, setQuery] = useState("");
	const [includeInternal, setIncludeInternal] = useState(false);
	const [filter, setFilter] = useState("all");
	const [status, setStatus] = useState<ReplyFilter>();
	function toggle(next: ReplyFilter) {
		setStatus(status === next ? undefined : next);
		if (filter === "events") {
			setFilter("all");
		}
	}
	const [showInternal, setShowInternal] = useState(() =>
		new URLSearchParams(location.hash.replace(/^#\??/, "")).has("debug"),
	);
	const snapshot = paused ?? entries;
	const matches = filterEntries(snapshot, filter, status, query);
	const visible = showInternal ? matches : matches.filter(entry => !entry.internal);
	const hiddenCount = query.trim() ? matches.length - visible.length : 0;
	const list = includeInternal ? matches : visible;
	return (
		<section className="timeline" aria-label="Журнал событий">
			<div className="toolbar">
				<Flex align="center" justify="space-between" noWrap>
					<Title level="3" weight="2">
						Журнал <span className="count">{list.length}</span>
					</Title>
					<Flex noWrap>
						<WrapTool {...treeWrap} />
						<Tool
							label={showInternal ? "Скрыть служебные" : "Показать служебные"}
							icon={showInternal ? Icon20ViewOutline : Icon20HideOutline}
							active={showInternal}
							onClick={() => setShowInternal(!showInternal)}
						/>
						<Tool
							label={paused ? "Продолжить" : "Пауза"}
							icon={paused ? Icon20Play : Icon20Pause}
							active={!!paused}
							onClick={() => setPaused(paused ? undefined : entries)}
						/>
						<Tool
							label="Скопировать журнал"
							icon={Icon20CopyOutline}
							disabled={!list.length}
							onClick={() => copy(formatJson(redactPayload(list, "clipboard")))}
						/>
						<Tool
							label="Очистить журнал"
							icon={Icon20DeleteOutline}
							disabled={!entries.length}
							onClick={() => {
								setPaused(undefined);
								setPair([]);
								clear();
							}}
						/>
					</Flex>
				</Flex>
				<div className="filters">
					<SegmentedControl
						aria-label="Тип записи"
						size="m"
						value={filter}
						onChange={next => {
							setFilter(next);
							setStatus(undefined);
						}}
						options={[
							{ value: "all", label: "Все" },
							{ value: "requests", label: "Запросы" },
							{ value: "events", label: "События" },
						]}
					/>
					<Flex noWrap align="center" gap={0}>
						<Input
							className="grow"
							type="search"
							before={<Icon20Search className="search-icon" />}
							placeholder="Поиск в журнале"
							aria-label="Поиск по имени, параметрам и ответу"
							value={query}
							onChange={e => {
								setQuery(e.target.value);
								if (!e.target.value.trim()) {
									setIncludeInternal(false);
								}
							}}
						/>
						<Tool
							label="Только ошибки"
							icon={Icon20ErrorCircleOutline}
							active={status === "error"}
							onClick={() => toggle("error")}
						/>
						<Tool
							label="Запросы без ответа"
							icon={Icon20MessageClockOutline}
							active={status === "unanswered"}
							onClick={() => toggle("unanswered")}
						/>
					</Flex>
				</div>
				{!showInternal && (hiddenCount > 0 || includeInternal) && (
					<Flex align="center">
						{!includeInternal && <span>Скрытых совпадений: {hiddenCount}</span>}
						<Button
							mode="tertiary"
							size="s"
							onClick={() => setIncludeInternal(!includeInternal)}
						>
							{includeInternal ? "Скрыть обратно" : "Показать"}
						</Button>
					</Flex>
				)}
				{first && (
					<div className="comparison">
						<Flex align="center" justify="space-between">
							<strong>
								{second ? "Сравнение ответов" : "Выберите второй ответ"}
							</strong>
							<Button mode="tertiary" onClick={() => setPair([])}>
								Закрыть
							</Button>
						</Flex>
						{pair.map((item, i) => (
							<code className="response-name" key={item.id}>
								{i ? "+" : "−"} {formatTime(item.ts)} {item.name}
							</code>
						))}
						{diff && (
							<div className="json">
								{!diff.changes.length && (
									<Placeholder>В открытых данных отличий нет</Placeholder>
								)}
								{diff.changes.map(change => (
									<div key={change.path}>
										<code>{change.path}</code>
										{change.hiddenChange && (
											<div>Скрытые значения отличаются</div>
										)}
										{!change.hiddenChange && change.before !== undefined && (
											<pre className="failure">
												− {formatJson(change.before)}
											</pre>
										)}
										{!change.hiddenChange && change.after !== undefined && (
											<pre className="success">
												+ {formatJson(change.after)}
											</pre>
										)}
									</div>
								))}
								{diff.truncated && <div>Показаны первые 200 изменений.</div>}
							</div>
						)}
					</div>
				)}
				{paused && (
					<Button mode="tertiary" onClick={() => setPaused(undefined)}>
						Запись продолжается. Показать новые события
					</Button>
				)}
			</div>
			<div className="rows">
				{list.map(entry => (
					<Row
						key={entry.head.id}
						first={first?.id}
						compare={compare}
						{...entry}
						wrap={treeWrap.enabled}
						edit={edit}
						copy={copy}
					/>
				))}
				{!list.length && !hiddenCount && (
					<Placeholder>
						{snapshot.length
							? "Нет совпадений. Проверьте фильтры."
							: "Здесь появятся вызовы и события VK Bridge."}
					</Placeholder>
				)}
			</div>
		</section>
	);
}
