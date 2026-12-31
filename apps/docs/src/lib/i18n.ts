// UI strings. Russian mirrors the strings the site shipped with Starlight.
export type Locale = "ru" | "en";

export const LOCALES: readonly Locale[] = ["ru", "en"];

const ru = {
	search: "Поиск",
	searchPh: "Поиск по документации",
	searchHint: "Поиск появится после сборки сайта",
	noResults: "Ничего не найдено",
	table: "Таблица",
	screenshots: "Скриншоты",
	enlarge: "Увеличить",
	toc: "На этой странице",
	anchor: "Ссылка на раздел",
	prev: "Назад",
	next: "Далее",
	menu: "Меню",
	close: "Закрыть",
	skip: "Перейти к содержимому",
	theme: "Переключить тему",
	copy: "Скопировать код",
	copied: "Скопировано",
	copyFailed: "Не удалось скопировать",
	lang: "EN",
	langLabel: "English version",
	pm: "Пакетный менеджер",
	docs: "Документация",
	packagePages: "Страницы пакета",
	pagesNav: "Навигация по страницам",
	tagline: "Инструменты для VK Mini Apps",
	packages: "Пакеты",
	home: "Главная",
	breadcrumb: "Хлебные крошки",
	hintSel: "выбрать",
	hintOpen: "открыть",
	hintEsc: "закрыть",
};

export type Strings = typeof ru;

const en: Strings = {
	search: "Search",
	searchPh: "Search documentation",
	searchHint: "Search is available after a site build",
	noResults: "No results",
	table: "Table",
	screenshots: "Screenshots",
	enlarge: "Enlarge",
	toc: "On this page",
	anchor: "Link to section",
	prev: "Previous",
	next: "Next",
	menu: "Menu",
	close: "Close",
	skip: "Skip to content",
	theme: "Toggle theme",
	copy: "Copy code",
	copied: "Copied",
	copyFailed: "Copy failed",
	lang: "RU",
	langLabel: "Русская версия",
	pm: "Package manager",
	docs: "Documentation",
	packagePages: "Pages for",
	pagesNav: "Page navigation",
	tagline: "Tooling for VK Mini Apps",
	packages: "Packages",
	home: "Home",
	breadcrumb: "Breadcrumb",
	hintSel: "select",
	hintOpen: "open",
	hintEsc: "close",
};

const dict: Record<Locale, Strings> = { ru, en };

export const t = (locale: Locale): Strings => dict[locale] ?? dict.ru;
