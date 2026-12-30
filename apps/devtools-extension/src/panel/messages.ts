import { useI18n } from "@vkma.dev/ui";
const en = {
	noTab: "The extension couldn't identify the active tab.",
	waitingHint:
		"Open a mini app to see its requests and events. If the app doesn't use @vkma.dev/bridge, the extension captures messages between the app and VK.",
	executeEmpty: "Open a mini app to call Bridge methods here.",
	clientsEmpty: "Each mini app appears here when its frame loads.",
	noBridge:
		"The extension didn't detect @vkma.dev/bridge. It captures messages between the app and VK instead. You can still view events and call methods.",
	noTabs: "No VK tabs open",
	pending: "The extension hasn't connected to any VK tabs",
	open: "Open a VK mini app in any tab to see its requests and events here.",
	reload: "Reload the VK tab. The extension starts capturing messages when the page loads.",
	openSide: "Open the side panel for this tab",
	connecting: "Connecting to this tab…",
	noHost: "The extension couldn't connect to this tab",
	noHostHint:
		"Open a mini app in this tab, for example on vk.com or vk.ru, then reopen the panel.",
	retry: "Retry",
};

const ru: typeof en = {
	noTab: "Не удалось определить активную вкладку.",
	waitingHint:
		"Откройте мини-приложение, чтобы увидеть его запросы и события. Если приложение не использует @vkma.dev/bridge, расширение перехватит сообщения между приложением и VK.",
	executeEmpty: "Откройте мини-приложение, чтобы вызывать здесь методы Bridge.",
	clientsEmpty: "Мини-приложение появится здесь, когда загрузится его фрейм.",
	noBridge:
		"Расширение не нашло @vkma.dev/bridge и перехватывает сообщения между приложением и VK. Вы по-прежнему можете смотреть события и вызывать методы.",
	noTabs: "Нет открытых вкладок VK",
	pending: "Нет связи с открытыми вкладками VK",
	open: "Откройте мини-приложение VK в любой вкладке. Здесь появятся его запросы и события.",
	reload: "Обновите вкладку VK. Расширение начинает получать сообщения при загрузке страницы.",
	openSide: "Открыть боковую панель для этой вкладки",
	connecting: "Подключение ко вкладке…",
	noHost: "Расширение не подключено к этой вкладке",
	noHostHint:
		"Откройте в этой вкладке мини-приложение, например на vk.com или vk.ru. Затем откройте панель заново.",
	retry: "Повторить",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
