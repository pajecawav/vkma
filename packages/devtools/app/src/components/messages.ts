import { useI18n } from "@vkma.dev/ui";
const en = {
	connecting: "Connecting to the dev server…",
	auth: "Authorization required",
	authHint:
		"This dev server only accepts trusted connections. Request a code — it prints in the dev server terminal — and enter it here once per browser.",
	requesting: "Requested…",
	request: "Request a code",
	checking: "Checking…",
	trust: "Trust this browser",
	wrong: "That code did not work — it may have expired. Request a new one.",
	tip: "Tip: the terminal also prints a one-click link.",
	error: "Connection error",
	disconnected: "Disconnected",
	disconnectedHint:
		"The dev server link dropped — it may be restarting. Reconnect when it is back.",
	reconnect: "Reconnect",
};

const ru: typeof en = {
	connecting: "Подключение к серверу разработки…",
	auth: "Требуется авторизация",
	authHint:
		"Сервер принимает только доверенные подключения. Запросите код и введите его из терминала сервера. Это нужно сделать один раз для каждого браузера.",
	requesting: "Запрашиваем…",
	request: "Получить код",
	checking: "Проверяем…",
	trust: "Доверять браузеру",
	wrong: "Код не подошёл или устарел. Запросите новый.",
	tip: "В терминале также есть ссылка для входа в один клик.",
	error: "Ошибка подключения",
	disconnected: "Нет связи",
	disconnectedHint:
		"Связь с сервером разработки потеряна. Возможно, он перезапускается. Подключитесь снова, когда он заработает.",
	reconnect: "Подключиться снова",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
