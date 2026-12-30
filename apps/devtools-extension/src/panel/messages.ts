import { useI18n } from "@vkma.dev/ui";
const en = {
	noTab: "This panel has no tab to watch.",
	waitingHint:
		"Open a mini app — every request and event lands here, through the app’s own @vkma.dev/bridge when it has one, or through the traffic sniffer when it doesn’t.",
	executeEmpty: "No mini app clients yet. Open one — then execute bridge events here.",
	clientsEmpty: "No mini app frames yet — clients appear here as soon as one loads.",
	noBridge:
		"No vkma bridge on this page — traffic is captured via the sniffer (spy mode). Events and execute still work.",
	noTabs: "Nothing is being watched yet",
	pending: "The watched tabs host no devtools panel yet",
	open: "Open a VK page with a mini app in any tab — it appears here automatically.",
	reload: "The host script injects on page load — reload a watched VK tab and its traffic appears here.",
	openSide: "Open the side panel for this tab",
	connecting: "Connecting to this tab…",
	noHost: "No devtools host on this tab",
	noHostHint:
		"The panel watches one tab. Open a VK page with a mini app (vk.com, vk.ru and friends), then reopen this panel.",
	retry: "Retry",
};

const ru: typeof en = {
	noTab: "Не удалось определить вкладку для наблюдения.",
	waitingHint:
		"Откройте мини-приложение. Здесь появятся его запросы и события. Если в приложении нет @vkma.dev/bridge, трафик перехватит сниффер.",
	executeEmpty: "Откройте мини-приложение, чтобы вызывать здесь методы Bridge.",
	clientsEmpty: "Клиенты появятся здесь, когда загрузится фрейм мини-приложения.",
	noBridge:
		"На странице нет vkma bridge. Трафик перехватывает сниффер. Просмотр событий и вызов методов доступны.",
	noTabs: "Нет вкладок для наблюдения",
	pending: "Расширение ещё не подключилось к вкладкам",
	open: "Откройте страницу VK с мини-приложением в любой вкладке. Она появится здесь автоматически.",
	reload: "Скрипт расширения запускается при загрузке страницы. Обновите вкладку VK, чтобы увидеть её трафик.",
	openSide: "Открыть боковую панель для этой вкладки",
	connecting: "Подключение к вкладке…",
	noHost: "Расширение не подключено к этой вкладке",
	noHostHint:
		"Панель следит за одной вкладкой. Откройте страницу VK с мини-приложением (например, на vk.com или vk.ru), а затем снова откройте панель.",
	retry: "Повторить",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
