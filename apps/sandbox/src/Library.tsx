import { redactPayload } from "@vkma.dev/protocol";
import { defineGlobalModal, useModalProps, useNavigator } from "@vkma.dev/router/preset";
import { formatPayloadPreview } from "@vkma.dev/ui";
import { Icon20DeleteOutline, Icon24PenOutline } from "@vkontakte/icons";
import {
	Button,
	Flex,
	Header,
	Input,
	Placeholder,
	Search,
	SimpleCell,
	Subhead,
} from "@vkontakte/vkui";
import { createContext, useContext, useEffect, useMemo, useState, type ReactElement } from "react";
import { parseCall, type Call } from "./call";
import { Sheet, Tool } from "./Controls";
import { describeError } from "./Editor";
import { examples, loadRemote, newPreset, writePreset, type Example, type Preset } from "./presets";
import { recentCall, type Entry } from "./runtime";

export function usePresets(
	notify: (message: string) => void,
	call: Call | undefined,
	activeKey: string | undefined,
	setActiveKey: (key?: string) => void,
) {
	const [items, setItems] = useState<Preset[]>([]);
	const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
	useEffect(() => {
		let cancelled = false;
		void loadRemote().then(
			result => {
				if (!cancelled) {
					setItems(result);
					setStatus("ready");
				}
			},
			() => {
				if (!cancelled) {
					setStatus("error");
				}
			},
		);
		return () => {
			cancelled = true;
		};
	}, []);
	async function commit(preset: Preset, remove: boolean, select: boolean) {
		await writePreset(preset, remove);
		setItems(previous => {
			const rest = previous.filter(item => item.key !== preset.key);
			return remove ? rest : [preset, ...rest];
		});
		if (select || (remove && activeKey === preset.key)) {
			setActiveKey(remove ? undefined : preset.key);
		}
		notify(remove ? "Пресет удалён" : "Пресет сохранён");
	}
	return { items, activeKey, call, status, commit };
}

export const PresetContext = createContext<ReturnType<typeof usePresets> | null>(null);

// Keep the draft and storage values out of the router's history.state.
export const presetModal = defineGlobalModal("preset", {
	component: PresetDialog,
	props: {} as { kind: "rename" | "remove"; key: string },
});

function PresetDialog(): ReactElement {
	const navigator = useNavigator();
	const action = useModalProps(presetModal);
	const { items, activeKey, call, commit, status } = useContext(PresetContext)!;
	const stored = items.find(item => item.key === (action?.key ?? activeKey));
	const remove = action?.kind === "remove";
	const [title, setTitle] = useState(stored?.title ?? call?.name.replace(/^VKWebApp/, "") ?? "");
	const [error, setError] = useState("");
	const [writing, setWriting] = useState(false);
	const source = action ? stored : call;
	if (!source) {
		return (
			<Sheet title="Пресет">
				<Placeholder>Запрос недоступен. Выберите его заново.</Placeholder>
			</Sheet>
		);
	}
	async function submit(data: Call, copy = false) {
		setWriting(true);
		try {
			const preset =
				stored && !copy
					? { ...data, key: stored.key, title: title.trim() }
					: newPreset(data, title);
			await commit(preset, remove, !action);
			navigator.hideModal();
		} catch (reason) {
			setError(describeError(reason));
			setWriting(false);
		}
	}
	const disabled = status === "loading" || writing || (!remove && !title.trim());
	return (
		<Sheet
			title={remove ? "Удалить пресет?" : action ? "Переименовать" : "Сохранить пресет"}
			writing={writing}
		>
			{remove ? (
				<strong>{title}</strong>
			) : (
				<Input
					autoFocus
					placeholder="Название пресета"
					value={title}
					maxLength={100}
					onChange={e => setTitle(e.target.value)}
				/>
			)}
			<Subhead className="muted">VK Storage текущего приложения</Subhead>
			{error && (
				<span role="alert" className="failure">
					{error}
				</span>
			)}
			<Button
				size="l"
				appearance={remove ? "negative" : "accent"}
				loading={writing}
				disabled={disabled}
				onClick={() => void submit(source)}
			>
				{remove ? "Удалить" : !action && stored ? "Обновить пресет" : "Сохранить"}
			</Button>
			{!action && stored && (
				<Button
					mode="secondary"
					size="l"
					disabled={disabled}
					onClick={() => void submit(source, true)}
				>
					Сохранить как новый
				</Button>
			)}
		</Sheet>
	);
}

function recentCalls(entries: Entry[]) {
	const unique = new Map<string, Example>();
	for (const { head, internal } of entries) {
		if (internal || head.name === "VKWebAppInit") {
			continue;
		}
		const call = recentCall(head);
		if (!call) {
			continue;
		}
		const title = `${call.name.replace(/^VKWebApp/, "")} ${formatPayloadPreview(redactPayload(call.params, "preview"))}`;
		unique.set(JSON.stringify(call), { ...call, title });
		if (unique.size === 8) {
			break;
		}
	}
	return [...unique.values()];
}

export function Library({
	entries,
	edit,
}: {
	entries: Entry[];
	edit: (call: Call, key?: string) => void;
}) {
	const navigator = useNavigator();
	const { items, activeKey, status } = useContext(PresetContext)!;
	const [query, setQuery] = useState("");
	const term = query.trim().toLowerCase();
	const matches = (item: Example) => `${item.title} ${item.name}`.toLowerCase().includes(term);
	const mine = items.filter(matches);
	const recent = useMemo(() => recentCalls(entries), [entries]);
	const groups = Object.entries({ Недавние: recent, ...examples })
		.map(([title, values]) => ({ title, rows: values.filter(matches) }))
		.filter(group => group.rows.length);
	return (
		<section className="library" aria-label="Пресеты">
			<Header size="l">Пресеты</Header>
			<Search
				value={query}
				placeholder="Название или метод"
				onChange={event => setQuery(event.target.value)}
			/>
			<div className="rows">
				{(!term || mine.length > 0) && (
					<>
						<Header size="s">Мои · VK Storage</Header>
						{mine.map(item => (
							<Flex key={item.key} align="center" noWrap>
								<SimpleCell
									className="grow"
									activated={item.key === activeKey}
									subtitle={<code>{item.name}</code>}
									onClick={() =>
										edit(parseCall(item.name, item.params), item.key)
									}
								>
									{item.title}
								</SimpleCell>
								<Tool
									label={`Переименовать ${item.title}`}
									icon={Icon24PenOutline}
									onClick={() =>
										void navigator.showGlobalModal(presetModal, {
											props: { kind: "rename", key: item.key },
										})
									}
								/>
								<Tool
									label={`Удалить ${item.title}`}
									icon={Icon20DeleteOutline}
									onClick={() =>
										void navigator.showGlobalModal(presetModal, {
											props: { kind: "remove", key: item.key },
										})
									}
								/>
							</Flex>
						))}
						{!mine.length && (
							<Placeholder>
								{status === "loading"
									? "Загрузка…"
									: status === "error"
										? "Не удалось загрузить пресеты из VK Storage."
										: "Сохраните запрос кнопкой закладки в редакторе."}
							</Placeholder>
						)}
					</>
				)}
				{groups.map(({ title, rows }) => (
					<section key={title}>
						<Header size="s">{title}</Header>
						{rows.map(item => (
							<SimpleCell
								key={JSON.stringify(item)}
								chevron="always"
								subtitle={<code>{item.name}</code>}
								onClick={() => edit(parseCall(item.name, item.params))}
							>
								{item.title}
							</SimpleCell>
						))}
					</section>
				))}
				{!mine.length && !groups.length && <Placeholder>Ничего не найдено</Placeholder>}
			</div>
		</section>
	);
}
