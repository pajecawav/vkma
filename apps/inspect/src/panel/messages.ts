import { useI18n } from "@vkma.dev/ui";
const en = {
	idTaken: "The peer ID is taken on the signaling server.",
	signingFailed: "Could not create the signing key.",
	idFailed: "Could not settle a peer ID.",
	connect: "Connect",
	signalingError: "Signaling error.",
	retry: "Retry",
	unknown: "unknown app",
	deny: "Deny",
	always: "Always allow",
	allow: "Allow",
	waitingHint: "Add the inspector script to your mini app — the snippet lives behind the",
	networkHint:
		"button in the top bar. Phones on another network than this panel need a direct WebRTC path (STUN-only, no relays): if nothing arrives, put both on the same Wi-Fi.",
	executeEmpty:
		"No mini app pages connected yet — allow one in, then execute bridge events here.",
	clientsEmpty:
		"No mini app pages yet — they appear here as soon as one loads the inspector script and you approve it.",
	noBridge:
		"No vkma bridge on this page — traffic is captured from the native bridge / page listeners. On desktop iframes outgoing calls are invisible without the devtools extension.",
	revoke: "Revoke access",
	app: (id: string) => `app ${id}`,
	title: "Connect a mini app",
	online: "Signaling online",
	connecting: "Connecting to signaling…",
	error: "Signaling error",
	direct: "· WebRTC direct, no relays",
	directHint: "Peer-to-peer: STUN only, no TURN relay exists in the config",
	captureStacks: "Capture call stacks",
	captureStacksHint:
		"Include script paths and function names in Timeline. Copy the updated script tag or console import and reload the app.",
	script: "In the mini app page — first in",
	scriptHint:
		"The tag must load BEFORE the app bundle: vk-bridge freezes its transport references at import, and the inspector wraps the native bridge first. Works on the phone (VK webview), in iframes and in production builds.",
	snippet: "Script tag snippet",
	console: "Or from the console",
	consoleHint:
		"For a quick look on a page you already have open (your own page — vk.com's CSP may block console imports). Loaded late, it sees less: only bridge methods that already exist.",
	importLine: "Console import snippet",
	sandbox: "Open Sandbox",
	sandboxHint:
		"Use the default Sandbox or enter the ID of another mini app serving sandbox.vkma.dev. Only open this link on your own devices.",
	sandboxId: "Sandbox app ID",
	appId: "App ID",
	link: "Sandbox link",
	approval: "Require approval",
	approvalHint: "New pages park until you allow them.",
	toggle: "Toggle the approval gate",
	warning:
		"The snippet contains the panel ID and public key. While the panel is closed, someone else could claim its ID on the signaling server. Paste the snippet only on trusted pages. If you shared it by mistake, rotate the ID below.",
	id: "Id",
	settling: "settling…",
	rotate: "Rotate",
	rotateHint:
		"Rotating also frees an id the signaling server refuses to hand back (a hijack or a stale registration). Pages already holding the old snippet keep retrying a dead id until you update it.",
	pin: "Keep this id across tabs",
	pinHint:
		"Pinned: new tabs of this panel answer the same id — earlier snippets keep working. Unpinned: the id lives in this tab only, a fresh tab mints a fresh one.",
	pinTooltip:
		"Pin the id to this origin — snippets survive tab restarts; a leaked id lives longer too",
	renderError: "The panel hit a render error",
	renderHint:
		"A remote row (event, client card or execute result) failed to render. The connection is still live — reload to reconnect, and consider denying the page that sent it.",
	reload: "Reload panel",
};

const ru: typeof en = {
	idTaken: "Этот ID уже занят на сигнальном сервере.",
	signingFailed: "Не удалось создать ключ подписи.",
	idFailed: "Не удалось получить ID панели.",
	connect: "Подключить",
	signalingError: "Ошибка подключения к сигнальному серверу.",
	retry: "Повторить",
	unknown: "неизвестное приложение",
	deny: "Отклонить",
	always: "Всегда разрешать",
	allow: "Разрешить",
	waitingHint: "Добавьте скрипт инспектора в мини-приложение. Чтобы скопировать код, нажмите",
	networkHint:
		"вверху. Если события не приходят, подключите оба устройства к одной сети Wi-Fi. Инспектору нужно прямое соединение WebRTC без ретрансляторов.",
	executeEmpty: "Разрешите подключение мини-приложения, чтобы вызывать здесь методы Bridge.",
	clientsEmpty:
		"Клиенты появятся здесь, когда страница загрузит скрипт инспектора и вы разрешите подключение.",
	noBridge:
		"На странице нет vkma bridge. Инспектор получает трафик через нативный мост и обработчики страницы. Чтобы видеть исходящие вызовы во фреймах на компьютере, установите расширение DevTools.",
	revoke: "Отозвать доступ",
	app: (id: string) => `Приложение ${id}`,
	title: "Подключить мини-приложение",
	online: "Сервер на связи",
	connecting: "Подключение к серверу…",
	error: "Ошибка подключения",
	direct: "· WebRTC без ретрансляторов",
	directHint: "Прямое соединение через STUN. TURN-серверы не используются.",
	captureStacks: "Собирать стеки вызовов",
	captureStacksHint:
		"В журнале появятся пути к скриптам и имена функций. Скопируйте обновлённый тег или код для консоли и перезагрузите приложение.",
	script: "Вставьте скрипт в начало",
	scriptHint:
		"Загрузите скрипт до кода приложения. При импорте vk-bridge сохраняет ссылки на транспорт, поэтому инспектору нужно подключиться раньше. Работает на телефоне в WebView VK, во фреймах и в продакшене.",
	snippet: "Код для вставки на страницу",
	console: "Или через консоль",
	consoleHint:
		"Для быстрой проверки на уже открытой странице вашего приложения. На vk.com импорт может блокировать политика CSP. При позднем подключении инспектор видит только уже доступные методы моста.",
	importLine: "Код для консоли",
	sandbox: "Открыть Sandbox",
	sandboxHint:
		"Используйте стандартный Sandbox или введите ID другого мини-приложения, которое открывает sandbox.vkma.dev. Открывайте ссылку только на своих устройствах.",
	sandboxId: "ID приложения Sandbox",
	appId: "ID приложения",
	link: "Ссылка на Sandbox",
	approval: "Подтверждать подключения",
	approvalHint: "Новые страницы ждут вашего разрешения.",
	toggle: "Запрашивать подтверждение подключения",
	warning:
		"Код подключения содержит ID и открытый ключ панели. Пока панель закрыта, другой участник может занять её ID на сигнальном сервере. Вставляйте код только на доверенных страницах. Если вы поделились им по ошибке, смените ID ниже.",
	id: "ID",
	settling: "получаем ID…",
	rotate: "Сменить ID",
	rotateHint:
		"Смените ID, если сервер не возвращает его из-за чужой или зависшей регистрации. Обновите код на подключённых страницах, иначе они продолжат обращаться к старому ID.",
	pin: "Сохранять ID для всех вкладок",
	pinHint:
		"С закреплённым ID прежний код подключения работает и в новых вкладках. Без закрепления у каждой вкладки свой ID.",
	pinTooltip:
		"Закрепить ID за этим сайтом. Код продолжит работать после закрытия вкладки, в том числе при утечке.",
	renderError: "Ошибка отображения панели",
	renderHint:
		"Не удалось отобразить событие, карточку клиента или результат вызова. Соединение по-прежнему активно. Перезагрузите панель и при необходимости отклоните подключение страницы, которая отправила данные.",
	reload: "Перезагрузить панель",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
