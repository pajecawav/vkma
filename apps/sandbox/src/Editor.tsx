import { catalogue, stubs } from "@vkma.dev/bridge-schema/catalogue";
import { redactPayload } from "@vkma.dev/protocol";
import {
	formatDuration,
	formatJson,
	JsonTree,
	ParamsEditor,
	ParamsPreview,
	useParamsPreview,
	ScopeOptions,
	TokenInfo,
	useCallPaste,
} from "@vkma.dev/ui";
import {
	Icon20BookmarkOutline,
	Icon20BookOutline,
	Icon20BracketsSlashOutline,
	Icon20IndentIncreaseOutline,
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
	IconButton,
	Input,
	Placeholder,
	SegmentedControl,
	Textarea,
	Title,
} from "@vkontakte/vkui";
import { useState } from "react";
import {
	apiMethod,
	apiDocs,
	bridgeDocs,
	apiParams,
	apiStub,
	authMethod,
	callCode,
	isObject,
	isLocal,
	hasTokenSlot,
	type Call,
	type ApiToken,
} from "./call";
import { Tool, WrapTool, type TreeWrap } from "./Controls";
import { appId, useMethodSupport, writeClipboard } from "./runtime";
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
	authenticated?: boolean;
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
		const params = name === apiMethod ? apiStub() : (stubs[name] ?? {});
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
							allowTap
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
				placeholder="VKWebApp… или bridge.send(…)"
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
					<IconButton
						className="tool"
						label="Каталог методов"
						onClick={() => {
							setOpen(!open);
							setIndex(-1);
						}}
					>
						<Icon20Dropdown />
					</IconButton>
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
	session?: ApiToken;
	tokenExpired: boolean;
	getToken: (scope: string) => void;
	forgetToken: () => void;
	attachToken: () => void;
	missingToken: boolean;
	missingLaunch?: string;
	previewParams?: Record<string, unknown>;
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
	missingToken,
	missingLaunch,
	delay,
}: Pick<
	EditorProps,
	"busy" | "send" | "stop" | "call" | "delay" | "missingToken" | "missingLaunch"
>) {
	return (
		<Button
			className="run"
			before={busy ? <Icon20SquareFilled /> : <Icon16Play />}
			onClick={busy ? stop : send}
			disabled={(!call || missingToken || !!missingLaunch) && !busy}
		>
			{busy || (delay ? `Через ${delay} с` : "Вызвать")}
		</Button>
	);
}

function TokenForm({
	session,
	busy,
	getToken,
	call,
}: Pick<EditorProps, "session" | "busy" | "getToken" | "call">) {
	const [scope, setScope] = useState(session?.scope ?? "");
	return (
		<Flex className="token-form" gap={6} align="center">
			<Input
				className="grow"
				placeholder="scope"
				slotProps={{ input: { list: "sandbox-scopes", "aria-label": "Права доступа" } }}
				value={scope}
				onChange={event => setScope(event.target.value)}
			/>
			<ScopeOptions id="sandbox-scopes" value={scope} />
			<Button mode="secondary" size="m" disabled={!!busy} onClick={() => getToken(scope)}>
				{isLocal(call) ? "Получить токен ОК" : "Получить токен"}
			</Button>
		</Flex>
	);
}

export function Editor(props: EditorProps) {
	const { draft, change, error, shareError, call, copy, result, delay, setDelay } = props;
	const [timing, setTiming] = useState(false);
	const [tree, setTree] = useState(false);
	const preview = useParamsPreview(draft.name, draft.text, !!props.previewParams);
	const api = apiParams(call);
	const bridgeUrl = bridgeDocs(draft.name.trim());
	const docs = apiDocs(call);
	const linked = hasTokenSlot(call);
	const local = isLocal(call);
	const { session, tokenExpired } = props;
	const requestToken = <TokenForm key={`${local}:${session?.scope}`} {...props} />;
	const { onPaste, invalidPaste } = useCallPaste(draft, imported =>
		change({
			name: imported.name,
			text: pretty(imported.params),
			autoFill: false,
		}),
	);
	return (
		<section
			className="editor"
			aria-label="Редактор запроса"
			onPaste={event => {
				if ((event.target as HTMLElement).matches(".method input, #params")) {
					onPaste(event);
				}
			}}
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
				<Flex align="center" gap={0}>
					<span className="muted hint">Ctrl / ⌘ + Enter</span>
					{bridgeUrl && (
						<Tooltip description="Документация VK Bridge">
							<IconButton
								className="tool"
								label="Документация VK Bridge"
								href={bridgeUrl}
								target="_blank"
								rel="noreferrer"
							>
								<Icon20BookOutline />
							</IconButton>
						</Tooltip>
					)}
					<Tool
						label="Форматировать JSON"
						icon={Icon20IndentIncreaseOutline}
						disabled={!call || preview.active}
						onClick={() =>
							call &&
							change({
								...draft,
								text: pretty(JSON.parse(draft.text.trim() || "{}")),
							})
						}
					/>
					<Tool
						label="Скопировать как код"
						icon={Icon20BracketsSlashOutline}
						disabled={!call}
						onClick={() => call && copy(callCode(call, appId, session?.scope))}
					/>
				</Flex>
			</Flex>
			<Method draft={draft} change={change} />
			{invalidPaste && (
				<div role="status" className="failure help">
					Вставьте один вызов bridge.send с явными значениями без переменных и функций.
				</div>
			)}
			<Flex
				className="params-header"
				gap={8}
				noWrap
				justify="space-between"
				align="center"
				marginBlockStart={12}
				marginBlockEnd={4}
			>
				{preview.available ? (
					<div className="params-switch">
						<SegmentedControl
							aria-label="Вид параметров"
							size="m"
							value={preview.active ? "preview" : "edit"}
							onChange={value => preview.toggle(value === "preview")}
							options={[
								{ value: "edit", label: "Параметры" },
								{ value: "preview", label: "Что уйдёт" },
							]}
						/>
					</div>
				) : (
					<label htmlFor="params">Параметры</label>
				)}
				{docs && (
					<a
						className="api-docs"
						href={docs.href}
						target="_blank"
						rel="noreferrer"
						aria-label={`Документация ${docs.method}`}
					>
						<Icon20BookOutline />
						<code>{docs.method}</code>
					</a>
				)}
			</Flex>
			{preview.active && call && props.previewParams && (
				<ParamsPreview ru original={call.params} resolved={props.previewParams} />
			)}
			<div hidden={preview.active}>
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
							slotProps={{ textArea: { ...field, "aria-label": "Параметры" } }}
						/>
					)}
				</ParamsEditor>
			</div>
			{props.missingLaunch && (
				<div role="status" className="failure help">
					Нет параметров запуска: {props.missingLaunch}
				</div>
			)}
			{(error || shareError) && (
				<div role="status" className={error ? "failure help" : "muted help"}>
					{error || shareError}
				</div>
			)}
			{api && (linked || !api.access_token) && (
				<Flex gap={6} marginBlockStart={8} align="center">
					{session ? (
						<>
							{tokenExpired ? null : linked && !props.missingToken ? (
								<span className="success">
									{local ? "Токен ОК подключён" : "Токен подключён"}
								</span>
							) : (
								<Button mode="secondary" onClick={props.attachToken}>
									{local ? "Использовать токен ОК" : "Использовать токен"}
								</Button>
							)}
							<Button
								mode="tertiary"
								disabled={!!props.busy}
								onClick={props.forgetToken}
							>
								Забыть токен
							</Button>
							<TokenInfo ru token={session}>
								{requestToken}
							</TokenInfo>
						</>
					) : (
						<>
							{requestToken}
							{linked && (
								<span className="failure help">
									Для подстановки нужен токен этой сессии.
								</span>
							)}
						</>
					)}
				</Flex>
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
						{result.authenticated &&
							session &&
							!tokenExpired &&
							draft.name === authMethod && (
								<Flex align="center" gap={6}>
									<Button mode="secondary" onClick={props.attachToken}>
										Перейти к API с токеном
									</Button>
									<TokenInfo ru token={session} />
								</Flex>
							)}
						<div className="json" key={result.start}>
							{tree ? (
								<JsonTree
									ru
									write={writeClipboard}
									value={result.data}
									wrap={props.treeWrap.enabled}
								/>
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
