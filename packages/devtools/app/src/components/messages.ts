import { useI18n } from "@vkma.dev/ui";
const en = {
	connecting: "Connecting to the dev server…",
	auth: "Verify this browser",
	authHint:
		"Request a code, then copy it here from the terminal where you started the dev server. You only need to do this once per browser.",
	requesting: "Requesting code…",
	request: "Request a code",
	checking: "Checking…",
	trust: "Trust this browser",
	wrong: "The code is incorrect or has expired. Request a new one.",
	tip: "You can also sign in using the link in the terminal.",
	error: "Connection error",
	disconnected: "Disconnected",
	disconnectedHint: "Check that the dev server is running, then reconnect.",
	reconnect: "Reconnect",
};

const ru: typeof en = {
	connecting: "Подключение к серверу разработки…",
	auth: "Подтвердите вход в этом браузере",
	authHint:
		'Нажмите "Получить код". Введите код из терминала, где вы запустили сервер разработки. Для каждого браузера это нужно сделать один раз.',
	requesting: "Запрашиваем…",
	request: "Получить код",
	checking: "Проверяем…",
	trust: "Доверять браузеру",
	wrong: "Код не подошёл или устарел. Запросите новый.",
	tip: "Можно войти и по ссылке из терминала.",
	error: "Ошибка подключения",
	disconnected: "Нет связи",
	disconnectedHint: "Проверьте, запущен ли сервер разработки, и подключитесь снова.",
	reconnect: "Подключиться снова",
};

const messages = { en, ru };

export function useMessages() {
	return messages[useI18n().locale];
}
