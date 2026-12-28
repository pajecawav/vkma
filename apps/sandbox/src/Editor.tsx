import { catalogue, stubs } from "@vkma.dev/bridge-schema/catalogue";
import { redactPayload } from "@vkma.dev/protocol";
import { formatDuration, formatJson, JsonTree, ParamsEditor, requestCode } from "@vkma.dev/ui";
import {
	Icon20BookmarkOutline,
	Icon20BracketsSlashOutline,
	Icon20CheckCircleOutline,
	Icon20QrCodeOutline,
	Icon20WarningTriangleOutline,
	Icon20Dropdown,
	Icon20ClockOutline,
	Icon20CopyOutline,
	Icon20Chain,
	Icon20ListBulletOutline,
	Icon16Play,
	Icon20SquareFilled,
	Icon20Cancel,
} from "@vkontakte/icons";
import {
	Button,
	CustomSelectOption,
	Flex,
	Input,
	Placeholder,
	Textarea,
	Title,
} from "@vkontakte/vkui";
import { useState } from "react";
import { isObject, type Call } from "./call";
import { Tool, WrapTool, type TreeWrap } from "./Controls";
import { appId, useMethodSupport } from "./runtime";
import { Tooltip } from "./Tooltip";

const methods = Object.keys(catalogue.props).toSorted();
export const pretty = (value: unknown) => JSON.stringify(value, null, 2);

export interface Draft {
	name: string;
	text: string;
	autoFill: boolean;
}
export interface Result {
	name: string;
	start: number;
	end: number;
	ok: boolean;
	data: unknown;
}

function Method({ draft, change }: { draft: Draft; change: (draft: Draft) => void }) {
	const [open, setOpen] = useState(false);
	const [index, setIndex] = useState(-1);
	const search = draft.name.trim().toLowerCase();
	const supported = useMethodSupport(open ? "" : draft.name.trim());
	const items = methods.includes(draft.name)
		? methods
		: methods.filter(method => method.toLowerCase().includes(search));
	const select = (name: string) => {
		const pristine = draft.autoFill || !draft.text.trim() || draft.text === "{}";
		const params = stubs[name] ?? {};
		const defaults = name === "VKWebAppGetAuthToken" ? { ...params, app_id: appId } : params;
		change({
			name,
			text: pristine ? pretty(defaults) : draft.text,
			autoFill: pristine,
		});
		setOpen(false);
	};
	return (
		<div
			className="method"
			onBlur={e => {
				if (!e.currentTarget.contains(e.relatedTarget)) {
					setOpen(false);
				}
			}}
		>
			<Input
				status={supported === false ? "error" : "default"}
				before={
					supported !== undefined && (
						<Tooltip
							description={
								supported
									? "Метод поддерживается"
									: "Клиент не заявляет поддержку метода. Можно вызвать вручную."
							}
						>
							<span
								className={`search-icon ${supported ? "success" : "failure"}`}
								role="img"
								aria-label={
									supported ? "Метод поддерживается" : "Метод не поддерживается"
								}
							>
								{supported ? (
									<Icon20CheckCircleOutline />
								) : (
									<Icon20WarningTriangleOutline />
								)}
							</span>
						</Tooltip>
					)
				}
				autoComplete="off"
				autoCapitalize="none"
				spellCheck={false}
				value={draft.name}
				placeholder="VKWebApp…"
				slotProps={{
					input: {
						role: "combobox",
						"aria-label": "Метод",
						"aria-expanded": open,
						"aria-controls": "methods",
						"aria-activedescendant": open && index >= 0 ? `method-${index}` : undefined,
					},
				}}
				onFocus={e => e.target.select()}
				onChange={e => {
					const name = e.target.value;
					if (methods.includes(name)) {
						select(name);
						return;
					}
					change({ ...draft, name });
					setOpen(true);
					setIndex(-1);
				}}
				onKeyDown={e => {
					if (e.key === "Escape") {
						setOpen(false);
					} else if (
						e.key === "Enter" &&
						open &&
						items[index] &&
						!e.metaKey &&
						!e.ctrlKey
					) {
						e.preventDefault();
						select(items[index]);
					} else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
						e.preventDefault();
						const next = Math.max(
							0,
							Math.min(items.length - 1, index + (e.key === "ArrowDown" ? 1 : -1)),
						);
						setOpen(true);
						setIndex(next);
						document
							.getElementById(`method-${next}`)
							?.scrollIntoView({ block: "nearest" });
					}
				}}
				after={
					<Tool
						label="Каталог методов"
						icon={Icon20Dropdown}
						onClick={() => {
							setOpen(!open);
							setIndex(-1);
						}}
					/>
				}
			/>
			{open && (
				<div className="suggestions" id="methods" role="listbox" aria-label="Методы">
					{items.map((name, i) => (
						<CustomSelectOption
							key={name}
							id={`method-${i}`}
							role="option"
							hovered={index === i}
							onMouseDown={event => event.preventDefault()}
							onClick={() => select(name)}
						>
							{name}
						</CustomSelectOption>
					))}
					{!items.length && <Placeholder>Свой метод можно вызвать по имени</Placeholder>}
				</div>
			)}
		</div>
	);
}

export interface EditorProps {
	draft: Draft;
	treeWrap: TreeWrap;
	change: (draft: Draft) => void;
	call?: Call;
	error?: string;
	shareError?: string;
	copy: (value: string) => void;
	share: () => void;
	mobile: () => void;
	save: () => void;
	send: () => void;
	stop: () => void;
	busy: string;
	delay: number;
	setDelay: (value: number) => void;
	result?: Result;
}

export function Run({
	busy,
	send,
	stop,
	call,
	delay,
}: Pick<EditorProps, "busy" | "send" | "stop" | "call" | "delay">) {
	return (
		<Button
			className="run"
			size="l"
			before={busy ? <Icon20SquareFilled /> : <Icon16Play />}
			onClick={busy ? stop : send}
			disabled={!call && !busy}
		>
			{busy || (delay ? `Через ${delay} с` : "Вызвать")}
		</Button>
	);
}

export function Editor(props: EditorProps) {
	const { draft, change, error, shareError, call, copy, result, delay, setDelay } = props;
	const [timing, setTiming] = useState(false);
	const [tree, setTree] = useState(false);
	return (
		<section
			className="editor"
			aria-label="Редактор запроса"
			onKeyDown={e => {
				if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !props.busy) {
					e.preventDefault();
					props.send();
				}
			}}
		>
			<Flex justify="space-between" align="center">
				<Title level="3" weight="2">
					Запрос
				</Title>
				<Flex align="center" gap={8}>
					<span className="muted hint">Ctrl / ⌘ + Enter</span>
					<Tool
						label="Скопировать как код"
						icon={Icon20BracketsSlashOutline}
						disabled={!call}
						onClick={() => call && copy(requestCode(call.name, call.params))}
					/>
				</Flex>
			</Flex>
			<Method draft={draft} change={change} />
			<Flex justify="space-between" align="center" marginBlockStart={12} marginBlockEnd={4}>
				<label htmlFor="params">Параметры</label>
				<Button
					mode="tertiary"
					disabled={!call}
					onClick={() => call && change({ ...draft, text: pretty(call.params) })}
				>
					Форматировать
				</Button>
			</Flex>
			<ParamsEditor
				ru
				name={draft.name}
				value={draft.text}
				onChange={text => change({ ...draft, text, autoFill: false })}
			>
				{field => (
					<Textarea
						id="params"
						className="params"
						grow={false}
						placeholder="{}"
						status={error ? "error" : "default"}
						slotProps={{ textArea: { ...field } }}
					/>
				)}
			</ParamsEditor>
			{(error || shareError) && (
				<div role="status" className={error ? "failure help" : "muted help"}>
					{error || shareError}
				</div>
			)}
			<Flex align="center" justify="space-between" marginBlock={12} gap={6}>
				<Flex noWrap gap={0}>
					<Tool
						label="Сохранить пресет"
						icon={Icon20BookmarkOutline}
						disabled={!call}
						onClick={props.save}
					/>
					<Tool
						label="Скопировать ссылку"
						icon={Icon20Chain}
						disabled={!call || !!shareError}
						onClick={props.share}
					/>
					<Tool
						label="QR-код и отправка на телефон"
						icon={Icon20QrCodeOutline}
						disabled={!call || !!shareError}
						onClick={props.mobile}
					/>
					<Tool
						label="Задержка"
						active={!!delay || timing}
						icon={Icon20ClockOutline}
						onClick={() => setTiming(!timing)}
					/>
				</Flex>
				<Run {...props} />
			</Flex>
			{timing && (
				<Flex gap={4} align="center" marginBlockEnd={12}>
					{[0, 1, 3, 5, 10, 15, 30].map(value => (
						<Button
							mode={delay === value ? "secondary" : "tertiary"}
							key={value}
							aria-pressed={delay === value}
							onClick={() => {
								setDelay(value);
								setTiming(false);
							}}
						>
							{value ? `${value} с` : "Сразу"}
						</Button>
					))}
					<Tool
						label="Скрыть задержку"
						icon={Icon20Cancel}
						onClick={() => setTiming(false)}
					/>
				</Flex>
			)}
			<div className="result" aria-live="polite">
				<Flex align="center" gap={8}>
					<Title level="3" weight="2">
						Ответ
					</Title>
					{result && (
						<>
							<span className={result.ok ? "success" : "failure"}>
								{result.ok ? "Успех" : "Ошибка"}
							</span>
							<span className="muted">
								{formatDuration(result.start, result.end)}
							</span>
							<Flex className="result-actions" noWrap>
								<Tool
									label={tree ? "Показать JSON" : "Показать дерево"}
									active={tree}
									icon={Icon20ListBulletOutline}
									onClick={() => setTree(!tree)}
								/>
								{tree && <WrapTool {...props.treeWrap} />}
								<Tool
									label="Скопировать ответ"
									icon={Icon20CopyOutline}
									onClick={() =>
										copy(formatJson(redactPayload(result.data, "clipboard")))
									}
								/>
							</Flex>
						</>
					)}
				</Flex>
				{result ? (
					<>
						<code className="response-name">{result.name}</code>
						<div className="json" key={result.start}>
							{tree ? (
								<JsonTree value={result.data} wrap={props.treeWrap.enabled} />
							) : (
								<pre>{formatJson(result.data)}</pre>
							)}
						</div>
					</>
				) : (
					<Placeholder>
						{props.busy ? "Ожидаем ответ…" : "Вызовите метод, чтобы увидеть результат."}
					</Placeholder>
				)}
			</div>
		</section>
	);
}

export function describeError(error: unknown) {
	if (error instanceof Error) {
		return error.name === "TimeoutError" ? "Время ожидания истекло" : error.message;
	}
	if (isObject(error) && isObject(error.error_data)) {
		return String(
			error.error_data.error_reason ?? error.error_data.error_msg ?? error.error_type,
		);
	}
	return "Не удалось выполнить операцию";
}
