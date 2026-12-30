import { useI18n } from "@vkma.dev/ui";
const en = {
	idTaken: 'This panel ID is already in use. Click "Rotate" in connection settings.',
	openTimeline: "Open timeline",
	settings: "Connection settings",
	scriptTab: "Script",
	consoleTab: "Console",
	trusted: "Trusted clients",
	noTrusted: "Select “Always allow” when a client connects to remember it here.",
	live: "Connected",
	automatic: "Connect without approval.",
	resetAll: "Reset all",
	confirmAll: "Reset all saved permissions?",
	confirmRevoke: (id: string) => `Revoke access for ${id}?`,
	revokeHint:
		"Affected clients will disconnect and cannot reconnect until you reload this panel. History is kept.",
	cancel: "Cancel",
	signingFailed: "Could not create the signing key.",
	idFailed: "Could not get a panel ID.",
	connect: "Connect",
	signalingError: "Signaling error.",
	retry: "Retry",
	unknown: "unknown app",
	deny: "Deny",
	always: "Always allow",
	allow: "Allow",
	waitingHint: "Click",
	networkHint:
		"and add the inspector script to your mini app. If the devices can't connect directly over WebRTC, try using the same Wi-Fi network.",
	executeEmpty: "Allow a mini app to connect before you call Bridge methods.",
	clientsEmpty:
		"A page appears here once it loads the inspector script and you approve the connection.",
	noBridge:
		"The inspector didn't detect @vkma.dev/bridge. It listens to the native bridge and page messages instead. To see outgoing calls from desktop iframes, install the DevTools extension.",
	revoke: "Revoke access",
	app: (id: string) => `app ${id}`,
	title: "Connect a mini app",
	online: "Signaling server connected",
	connecting: "Connecting to server…",
	error: "Server connection failed",
	direct: "· Direct WebRTC connection",
	directHint: "The devices connect directly using STUN. The inspector doesn't use TURN relays.",
	captureStacks: "Capture call stacks",
	captureStacksHint:
		"Show script paths and function names in Timeline. Copy the updated script tag or console import for the next page load.",
	script: "Place this script first in",
	scriptHint:
		"Load the inspector first because vk-bridge saves references to native methods when your app imports it. This works in the VK mobile WebView, in iframes and in production builds.",
	snippet: "Script tag",
	console: "Run in the console",
	consoleHint:
		"Run this code in your mini app's console. If the app has already loaded, the inspector may miss some calls. On vk.com, the page's content security policy may block the import.",
	importLine: "Console import",
	sandbox: "Open Sandbox",
	sandboxHint:
		"Keep the default ID or enter the ID of another mini app that loads sandbox.vkma.dev. Open the link only on your own devices.",
	sandboxId: "Sandbox app ID",
	appId: "App ID",
	link: "Sandbox link",
	approval: "Require approval",
	approvalHint: "New pages can connect only after you approve them.",
	warning:
		"Paste this code only on pages you trust. It contains the panel ID and public key. While the panel is closed, someone else can claim its ID on the signaling server. If you shared the code by mistake, click Rotate below.",
	id: "Panel ID",
	settling: "Getting ID…",
	rotate: "Rotate",
	rotateHint:
		"Changing the ID clears saved permissions. Update the inspector code on each page so it can reconnect.",
	pin: "Keep the same ID across tabs",
	pinHint:
		"By default, each tab gets a new ID. Turn this on to reuse the same code after you close and reopen the panel.",
	pinTooltip:
		"This browser will remember the ID for this site. Anyone you shared the code with can keep using it.",
	renderError: "The panel couldn't display data from a page",
	renderHint:
		"The connection is still open. Reload the panel to reconnect. If the error returns, deny the connection from the page that sent the data.",
	reload: "Reload panel",
};

const ru: typeof en = {
	idTaken: "Этот ID уже занят. Нажмите «Сменить ID» в настройках подключения.",
	openTimeline: "Открыть журнал",
	settings: "Настройки подключения",
	scriptTab: "Скрипт",
	consoleTab: "Консоль",
	trusted: "Доверенные клиенты",
	noTrusted: "Здесь появятся клиенты, для которых вы выберете «Всегда разрешать».",
	live: "На связи",
	automatic: "Подключаются без подтверждения.",
	resetAll: "Сбросить все",
	confirmAll: "Сбросить все разрешения?",
	confirmRevoke: (id: string) => `Отозвать доступ у клиента ${id}?`,
	revokeHint:
		"Клиенты с отозванным доступом отключатся и смогут подключиться снова только после перезагрузки панели. История сохранится.",
	cancel: "Отмена",
	signingFailed: "Не удалось создать ключ подписи.",
	idFailed: "Не удалось получить ID панели.",
	connect: "Подключить",
	signalingError: "Ошибка подключения к сигнальному серверу.",
	retry: "Повторить",
	unknown: "неизвестное приложение",
	deny: "Отклонить",
	always: "Всегда разрешать",
	allow: "Разрешить",
	waitingHint: "Нажмите",
	networkHint:
		"и добавьте скрипт инспектора в мини-приложение. Если устройства не могут соединиться напрямую через WebRTC, подключите их к одной сети Wi-Fi.",
	executeEmpty: "Разрешите подключение мини-приложения, чтобы вызывать здесь методы Bridge.",
	clientsEmpty:
		"Добавьте скрипт инспектора на страницу и разрешите подключение. Страница появится в этом списке.",
	noBridge:
		"Инспектор не нашёл @vkma.dev/bridge и перехватывает вызовы нативного моста и сообщения страницы. Чтобы видеть исходящие вызовы из фреймов на компьютере, установите расширение DevTools.",
	revoke: "Отозвать доступ",
	app: (id: string) => `Приложение ${id}`,
	title: "Подключить мини-приложение",
	online: "Сервер на связи",
	connecting: "Подключение к серверу…",
	error: "Ошибка подключения",
	direct: "· Прямое соединение WebRTC",
	directHint: "Устройства соединяются напрямую через STUN. Инспектор не использует TURN-серверы.",
	captureStacks: "Собирать стеки вызовов",
	captureStacksHint:
		"В журнале появятся пути к скриптам и имена функций. При следующей загрузке страницы используйте обновлённый тег или код для консоли.",
	script: "Вставьте скрипт в начало",
	scriptHint:
		"Загрузите инспектор до запуска приложения, пока vk-bridge не сохранил ссылки на нативные методы. Этот способ работает в мобильном WebView VK, во фреймах и в продакшене.",
	snippet: "Код для вставки на страницу",
	console: "Выполните в консоли",
	consoleHint:
		"Выполните код в консоли мини-приложения. Если приложение уже загрузилось, инспектор может пропустить часть вызовов. На vk.com политика безопасности страницы может запретить импорт.",
	importLine: "Код для консоли",
	sandbox: "Открыть Sandbox",
	sandboxHint:
		"Оставьте текущий ID или укажите ID другого мини-приложения, которое открывает sandbox.vkma.dev. Открывайте ссылку только на своих устройствах.",
	sandboxId: "ID приложения Sandbox",
	appId: "ID приложения",
	link: "Ссылка на Sandbox",
	approval: "Подтверждать подключения",
	approvalHint: "Новые страницы смогут подключиться только с вашего разрешения.",
	warning:
		"Вставляйте код только на страницах, которым доверяете. В нём есть ID и открытый ключ панели. Пока панель закрыта, кто-то другой может занять её ID на сигнальном сервере. Если вы случайно поделились кодом, смените ID ниже.",
	id: "ID панели",
	settling: "Получаем ID…",
	rotate: "Сменить ID",
	rotateHint:
		"При смене ID панель сбросит сохранённые разрешения. Чтобы страницы подключились снова, обновите на них код инспектора.",
	pin: "Сохранять ID для всех вкладок",
	pinHint:
		"По умолчанию у каждой вкладки свой ID. Если сохранить его, при следующем открытии панели менять код в приложении не придётся.",
	pinTooltip:
		"Браузер запомнит ID для этого сайта. Те, с кем вы поделились кодом, тоже смогут пользоваться им дальше.",
	renderError: "Не удалось показать данные со страницы",
	renderHint:
		"Соединение всё ещё открыто. Перезагрузите панель, чтобы подключиться заново. Если ошибка повторится, отклоните подключение страницы, которая отправила данные.",
	reload: "Перезагрузить панель",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
