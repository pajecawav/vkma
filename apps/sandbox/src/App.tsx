import bridge, { bridgeTap } from "@vkma.dev/bridge";
import {
	defineView,
	Modals,
	NotFound,
	useActiveStory,
	useInflate,
	useNavigator,
	type AppHandle,
} from "@vkma.dev/router/preset";
import { LaunchParams, useTokenExpired } from "@vkma.dev/ui";
import { VKMA_LOGO_PATH } from "@vkma.dev/ui/logo-path";
import {
	Icon16CheckOutline,
	Icon16CopyOutline,
	Icon16ErrorCircleOutline,
	Icon20BugOutline,
	Icon20ChevronUp,
	Icon20InfoCircleOutline,
} from "@vkontakte/icons";
import {
	Button,
	Flex,
	Input,
	SegmentedControl,
	Snackbar,
	SplitCol,
	SplitLayout,
	Title,
	useConfigProvider,
} from "@vkontakte/vkui";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
	attachToken,
	expired,
	apiParams,
	hasTokenSlot,
	isLocal,
	readToken,
	resolveLaunch,
	tokenRequest,
	slotFor,
	type ApiToken,
	authMethod,
	authResponse,
	decodeCall,
	encodeCall,
	blockedField,
	parseCall,
	withToken,
	type Call,
} from "./call";
import { Sheet } from "./Controls";
import { describeError, Editor, pretty, Run, type Draft, type Result } from "./Editor";
import { inspectorUrl, setInspector, type InspectorState } from "./inspector";
import { Library, PresetContext, presetModal, usePresets } from "./Library";
import {
	appId,
	appUrl,
	launch,
	launchQuery,
	sendRequest,
	writeClipboard,
	useLocationSync,
	useTimeline,
} from "./runtime";
import { Timeline } from "./Timeline";
import { Tooltip } from "./Tooltip";

const launchValues = Object.fromEntries(launch);

function draftFor(call?: Call): Draft {
	return call
		? { name: call.name, text: pretty(call.params), autoFill: false }
		: { name: "", text: "", autoFill: true };
}
function readDraft(hash: string) {
	try {
		return { draft: draftFor(decodeCall(hash)) };
	} catch {
		return { draft: draftFor(), error: "Не удалось прочитать запрос из ссылки" };
	}
}

function copyMessage(ok: boolean) {
	return ok ? "Скопировано" : "Нет доступа к буферу обмена";
}

function measure() {
	const style = getComputedStyle(document.querySelector(".sandbox") ?? document.documentElement);
	return {
		width: window.innerWidth,
		height: window.innerHeight,
		visible:
			window.visualViewport &&
			`${Math.round(window.visualViewport.width)} × ${Math.round(window.visualViewport.height)}`,
		insets: [style.paddingTop, style.paddingRight, style.paddingBottom, style.paddingLeft],
	};
}

export function LaunchInfo() {
	const { colorScheme, platform } = useConfigProvider();
	const [viewport, setViewport] = useState(measure);
	const [feedback, setFeedback] = useState<{ label: string; ok: boolean }>();
	useEffect(() => {
		if (feedback) {
			const timer = setTimeout(() => setFeedback(undefined), 2000);
			return () => clearTimeout(timer);
		}
	}, [feedback]);
	function copyButton(label: string, description: string, text: () => string) {
		const result = feedback?.label === label ? feedback : undefined;
		const Icon = !result
			? Icon16CopyOutline
			: result.ok
				? Icon16CheckOutline
				: Icon16ErrorCircleOutline;
		return (
			<Tooltip description={result ? copyMessage(result.ok) : description}>
				<Button
					mode="tertiary"
					appearance={result?.ok === false ? "negative" : "accent"}
					aria-label={description}
					before={<Icon />}
					onClick={async () => setFeedback({ label, ok: await writeClipboard(text()) })}
				>
					{label}
				</Button>
			</Tooltip>
		);
	}
	useEffect(() => {
		let frame = 0;
		function update() {
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => setViewport(measure()));
		}
		update();
		window.addEventListener("resize", update);
		window.visualViewport?.addEventListener("resize", update);
		const unsubscribe = bridgeTap.subscribe(event => {
			if (event.name === "VKWebAppUpdateConfig" || event.name === "VKWebAppUpdateInsets") {
				update();
			}
		});
		return () => {
			unsubscribe();
			cancelAnimationFrame(frame);
			window.removeEventListener("resize", update);
			window.visualViewport?.removeEventListener("resize", update);
		};
	}, []);
	return (
		<Sheet title="Параметры запуска">
			<Flex align="center" justify="space-between">
				<Title level="3" weight="2">
					Окружение
				</Title>
				{copyButton("URL WebView", "Скопировать текущий URL WebView", () => location.href)}
			</Flex>
			<div className="environment">
				<span className="muted">Клиент</span>
				<code>{launch.get("vk_platform") ?? platform}</code>
				<span className="muted">VKUI</span>
				<code>
					{platform} · {colorScheme}
				</code>
				<span className="muted">Окно</span>
				<code>
					{viewport.width} × {viewport.height}
				</code>
				{viewport.visible && (
					<>
						<span className="muted">Видимая область</span>
						<code>{viewport.visible}</code>
					</>
				)}
				<span className="muted">Safe area</span>
				<code>{viewport.insets.join(" ")}</code>
			</div>
			<Flex align="center" justify="space-between">
				<Title level="3" weight="2">
					Параметры запуска
				</Title>
				<Flex noWrap>
					{copyButton(
						"Строка",
						"Скопировать параметры запуска строкой без ?",
						() => launchQuery,
					)}
					{copyButton("JSON", "Скопировать параметры запуска как JSON", () =>
						pretty(Object.fromEntries(launch)),
					)}
				</Flex>
			</Flex>
			<LaunchParams
				params={launchValues}
				write={writeClipboard}
				renderTooltip={(label, button) => <Tooltip description={label}>{button}</Tooltip>}
			/>
		</Sheet>
	);
}

export function Inspector({ state }: { state: InspectorState }) {
	const [source, setSource] = useState(() => inspectorUrl(location.hash) ?? "");
	const [error, setError] = useState("");
	const url = inspectorUrl(source.split(/#\??|\?/)[1]?.split(/["'<>]/)[0] ?? "");
	return (
		<Sheet title="Inspector">
			{state === "loaded" ? (
				<>
					<p>
						Скрипт загружен. Проверьте соединение и подтвердите доступ в панели
						Inspector.
					</p>
					<Button size="l" onClick={() => setInspector()}>
						Отключить и перезагрузить
					</Button>
				</>
			) : (
				<>
					<p>
						Откройте{" "}
						<a href="https://inspect.vkma.dev" target="_blank" rel="noreferrer">
							inspect.vkma.dev
						</a>{" "}
						и вставьте код из Connect.
					</p>
					<Input
						value={source}
						placeholder="Ссылка или тег <script>"
						onChange={e => setSource(e.target.value)}
					/>
					{url && <code>{new URL(url).searchParams.get("id")}</code>}
					{state === "error" && (
						<span className="failure">
							Не удалось загрузить Inspector. Проверьте сеть и доступ к хранилищу.
						</span>
					)}
					{!url && (source || state === "invalid") && (
						<span className="failure">Нужны оба параметра: id и k</span>
					)}
					<p>
						Разрешайте доступ только своей панели. Она увидит события и параметры
						запуска, включая sign и токены, и сможет вызывать методы от вашего имени.
					</p>
					{error && <span className="failure">{error}</span>}
					<Button
						size="l"
						disabled={!url}
						onClick={() => {
							try {
								setInspector(url);
							} catch (reason) {
								setError(describeError(reason));
							}
						}}
					>
						Разрешить и перезагрузить
					</Button>
				</>
			)}
		</Sheet>
	);
}

const request = defineView("request");
const timeline = defineView("timeline");
const library = defineView("library");
export const views = [request, timeline, library];
const pages = {
	request: request.panel("index", {}),
	timeline: timeline.panel("timeline", {}),
	library: library.panel("library", {}),
};
type Tab = keyof typeof pages;

const compactHeader = matchMedia("(max-width: 520px)");
function watchHeader(update: () => void) {
	compactHeader.addEventListener("change", update);
	return () => compactHeader.removeEventListener("change", update);
}

export function App({
	app,
	inspector,
	initialHash,
}: {
	app: AppHandle;
	inspector: InspectorState;
	initialHash: string;
}) {
	useInflate(app);
	const tab = useActiveStory(app);
	const navigator = useNavigator();
	const setTab = useCallback(
		(next: Tab) => {
			void navigator.replace(pages[next], {});
		},
		[navigator],
	);
	const { colorScheme } = useConfigProvider();
	const iconsOnly = useSyncExternalStore(watchHeader, () => compactHeader.matches);
	const [initial] = useState(() => readDraft(initialHash));
	const [draft, setDraft] = useState(initial.draft);
	const [saved, setSaved] = useState(initial.draft);
	const [previous, setPrevious] = useState<{ draft: Draft; saved: Draft; key?: string }>();
	const [notice, notify] = useState(
		initial.error ??
			(inspector === "error" ? "Inspector недоступен. Песочница работает без него." : ""),
	);
	const [activeKey, setActiveKey] = useState<string>();
	const [delay, setDelay] = useState(0);
	const [busy, setBusy] = useState("");
	const [result, setResult] = useState<Result>();
	const [tokens, setTokens] = useState<ApiToken[]>([]);
	const [wrap, setWrap] = useState(false);
	const treeWrap = { enabled: wrap, toggle: () => setWrap(value => !value) };
	const cancel = useRef<AbortController | undefined>(undefined);
	const { entries, clear } = useTimeline();
	function change(next: Draft) {
		setPrevious(undefined);
		setDraft(next);
	}
	const load = useCallback(
		(call: Call, key?: string) => {
			if (draft.name !== saved.name || draft.text !== saved.text) {
				setPrevious(current => current ?? { draft, saved, key: activeKey });
			}
			const next = draftFor(call);
			setActiveKey(key);
			setDraft(next);
			setSaved(next);
			setResult(undefined);
		},
		[draft, saved, activeKey],
	);
	const edit = useCallback(
		(call?: Call, path?: string) => {
			if (call) {
				load(call);
			}
			setTab(path === "/timeline" ? "timeline" : path === "/library" ? "library" : "request");
		},
		[setTab, load],
	);
	function pick(call: Call, key?: string) {
		load(call, key);
		if (matchMedia("(max-width: 699px)").matches) {
			setTab("request");
		}
	}
	useEffect(() => {
		document.documentElement.classList.toggle("dark", colorScheme === "dark");
	}, [colorScheme]);
	const prompt = useRef(inspector === "confirm" || inspector === "invalid");
	useEffect(() => {
		if (prompt.current) {
			prompt.current = false;
			void navigator.showGlobalModal("inspector");
		}
	}, [navigator]);

	let call: Call | undefined;
	let error: string | undefined;
	let shareError: string | undefined;
	let encoded: string | undefined;
	try {
		const params: unknown = JSON.parse(draft.text.trim() || "{}");
		call = draft.name.trim() ? parseCall(draft.name, params) : undefined;
		const blocked = call && blockedField(call);
		if (!call) {
			encoded = "";
		} else if (blocked) {
			shareError = `Ссылка отключена: в ${blocked} есть закрытые данные или параметры URL.`;
			encoded = "";
		} else {
			encoded = encodeCall(call);
			if (!encoded) {
				shareError = "Запрос слишком длинный для ссылки";
			}
		}
	} catch (reason) {
		error = reason instanceof SyntaxError ? "Проверьте синтаксис JSON" : describeError(reason);
	}
	const presets = usePresets(notify, call, activeKey, key => {
		setActiveKey(key);
		if (key) {
			setSaved(draft);
			setPrevious(undefined);
		}
	});
	const stopSync = useLocationSync(encoded, tab, edit, notify);
	const copy = useCallback(async (value: string) => {
		notify(copyMessage(await writeClipboard(value)));
	}, []);
	const local = isLocal(call);
	const session = tokens.find(item => item.local === local);
	const tokenExpired = useTokenExpired(session);
	const linked = hasTokenSlot(call);
	const variables =
		call && draft.text.includes("{{") ? resolveLaunch(call.params, launchValues) : undefined;
	const missingLaunch = variables?.missing.join(", ");
	const missingToken =
		linked &&
		(!session || tokenExpired || !call || apiParams(call)?.access_token !== slotFor(call));
	const send = (request = call, attach = false) => {
		if (!request || cancel.current) {
			return;
		}
		const { name } = request;
		if (name === "VKWebAppSetLocation") {
			stopSync();
		}
		const controller = new AbortController();
		cancel.current = controller;
		setResult(undefined);
		const run = async () => {
			setBusy("Не ждать");
			const start = Date.now();
			try {
				if (linked && !attach && expired(session)) {
					throw new Error("Токен истёк. Получите новый токен.");
				}
				const data: unknown = await sendRequest(
					request,
					controller.signal,
					!attach && variables?.used ? call : undefined,
				);
				if (controller.signal.aborted) {
					return;
				}
				const token = readToken(request, data, appId);
				if (token) {
					setTokens(items => [
						...items.filter(item => item.local !== token.local),
						token,
					]);
					if (attach) {
						setDraft(current =>
							current === draft && call ? draftFor(attachToken(call)) : current,
						);
					}
				}
				if (attach && !token) {
					notify(`В ответе нет ${local ? "local_access_token" : "access_token"}`);
				}
				setResult({
					name,
					start,
					end: Date.now(),
					ok: true,
					...(name === authMethod ? authResponse(data, attach) : { data }),
					authenticated: !!token,
				});
			} catch (reason) {
				if (!controller.signal.aborted) {
					setResult({
						name,
						start,
						end: Date.now(),
						ok: false,
						data:
							reason instanceof Error
								? describeError(reason)
								: attach
									? authResponse(reason, true).data
									: reason,
					});
				}
			} finally {
				if (cancel.current === controller) {
					cancel.current = undefined;
					setBusy("");
				}
			}
		};
		if (delay && !attach) {
			const deadline = Date.now() + delay * 1000;
			setBusy(`Отмена · ${delay} с`);
			const timer = setInterval(() => {
				const seconds = Math.ceil((deadline - Date.now()) / 1000);
				if (seconds <= 0) {
					clearInterval(timer);
					void run();
				} else {
					setBusy(`Отмена · ${seconds} с`);
				}
			}, 1000);
			controller.signal.addEventListener("abort", () => clearInterval(timer));
		} else {
			void run();
		}
	};
	const run = {
		busy,
		call,
		missingToken,
		missingLaunch,
		delay,
		send: () => {
			if (call && !missingToken && !missingLaunch) {
				const request = variables?.used ? { ...call, params: variables.params } : call;
				send(linked && session ? withToken(request, session.value) : request);
			}
		},
		stop: () => {
			cancel.current?.abort();
			cancel.current = undefined;
			setBusy("");
		},
	};
	if (tab !== "request" && tab !== "timeline" && tab !== "library") {
		return <NotFound />;
	}
	// All three workspaces reuse the same editor and log. Keep them mounted
	// across story changes to retain invalid drafts, filters and scroll positions.
	return (
		<main className="sandbox" data-native={bridge.isWebView()}>
			<header className="top">
				<Flex align="center" gap={6} noWrap>
					<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
						<path fill="currentColor" d={VKMA_LOGO_PATH} />
					</svg>
					<Title level="3" weight="1">
						Sandbox
					</Title>
				</Flex>
				<nav>
					<SegmentedControl<Tab>
						aria-label="Разделы"
						size="m"
						value={tab}
						onChange={setTab}
						options={[
							{ value: "request", label: "Запрос" },
							{ value: "timeline", label: "Журнал" },
							{ value: "library", label: "Пресеты" },
						]}
					/>
				</nav>
				<Flex className="top-actions" gap={4} align="center" justify="end" noWrap>
					<Button
						mode="tertiary"
						appearance="neutral"
						aria-label={`Параметры запуска app${appId}`}
						before={<Icon20InfoCircleOutline />}
						onClick={() => void navigator.showGlobalModal("info")}
					>
						{!iconsOnly && `app${appId}`}
					</Button>
					<Button
						mode="outline"
						aria-label="Inspector"
						appearance={
							inspector === "loaded"
								? "accent"
								: inspector === "error"
									? "negative"
									: "neutral"
						}
						before={<Icon20BugOutline />}
						onClick={() => void navigator.showGlobalModal("inspector")}
					>
						{!iconsOnly && "Inspector"}
					</Button>
				</Flex>
			</header>
			<PresetContext.Provider value={presets}>
				<SplitLayout>
					<SplitCol width="42%" hidden={tab !== "library"}>
						<Library entries={entries} edit={pick} />
					</SplitCol>
					<SplitCol
						width={tab === "library" ? "58%" : "42%"}
						hidden={tab === "timeline"}
						className={tab === "library" ? "companion" : undefined}
					>
						<Editor
							{...run}
							previewParams={
								variables?.used || linked
									? (variables?.params ?? call?.params)
									: undefined
							}
							session={session}
							tokenExpired={tokenExpired}
							attachToken={() => {
								if (call) {
									pick(
										attachToken(call),
										apiParams(call) ? activeKey : undefined,
									);
								}
							}}
							getToken={scope => send(tokenRequest(appId, scope, local), true)}
							forgetToken={() => {
								setTokens(items => items.filter(item => item !== session));
								if (result?.authTokens) {
									setResult(undefined);
								}
								if (linked && call) {
									change(draftFor(withToken(call, "")));
								}
							}}
							treeWrap={treeWrap}
							draft={draft}
							change={change}
							replace={load}
							undo={
								previous && {
									restore: () => {
										setActiveKey(
											presets.items.find(item => item.key === previous.key)
												?.key,
										);
										setSaved(previous.saved);
										change(previous.draft);
										setResult(undefined);
									},
									dismiss: () => setPrevious(undefined),
								}
							}
							error={error}
							shareError={shareError}
							setDelay={setDelay}
							copy={copy}
							share={() => void copy(`${appUrl}#call=${encoded}`)}
							mobile={() => void navigator.showGlobalModal("mobile")}
							save={() => void navigator.showGlobalModal(presetModal)}
							result={result}
						/>
					</SplitCol>
					<SplitCol
						width="58%"
						hidden={tab === "library"}
						className={tab === "request" ? "companion" : undefined}
					>
						<Timeline
							entries={entries}
							clear={clear}
							edit={edit}
							copy={copy}
							treeWrap={treeWrap}
						/>
					</SplitCol>
				</SplitLayout>
				{tab === "timeline" && (
					<Flex className="quick" align="center" gap={8} padding={12} noWrap>
						<Tooltip description="Открыть редактор">
							<Button
								className="summary"
								before={<Icon20ChevronUp />}
								mode="secondary"
								appearance="neutral"
								align="left"
								onClick={() => setTab("request")}
							>
								<code>
									{draft.name || "Запрос"} <span>{draft.text}</span>
								</code>
							</Button>
						</Tooltip>
						<Run {...run} />
					</Flex>
				)}
				<Modals entries={app.modals} />
			</PresetContext.Provider>
			{notice && (
				<Snackbar key={notice} onClosed={() => notify("")}>
					{notice}
				</Snackbar>
			)}
		</main>
	);
}
