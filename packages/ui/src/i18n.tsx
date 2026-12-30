import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { messages } from "./messages.ts";

export type Locale = keyof typeof messages;
export const LOCALE_KEY = "vkma:locale";

export interface LocaleStorage {
	subscribe: (receive: (value: unknown) => void) => () => void;
	save: (locale: Locale) => void;
}

const browserStorage: LocaleStorage = {
	subscribe(receive) {
		const listener = (event: StorageEvent) => {
			if (event.key === LOCALE_KEY || event.key === null) {
				receive(event.newValue);
			}
		};
		window.addEventListener("storage", listener);
		return () => window.removeEventListener("storage", listener);
	},
	save(locale) {
		try {
			localStorage.setItem(LOCALE_KEY, locale);
		} catch {
			// Embedded panels may have no persistent storage.
		}
	},
};

function parseLocale(value: unknown): Locale {
	return value === "en" ? "en" : "ru";
}

function initialLocale(): Locale {
	try {
		return parseLocale(localStorage.getItem(LOCALE_KEY));
	} catch {
		return "ru";
	}
}

interface I18n {
	locale: Locale;
	t: typeof messages.en;
	setLocale: (locale: Locale) => void;
}

const LocaleContext = createContext<I18n>({ locale: "ru", t: messages.ru, setLocale: () => {} });

export function useI18n() {
	return useContext(LocaleContext);
}

export function LocaleProvider({
	storage = browserStorage,
	children,
}: {
	storage?: LocaleStorage;
	children: ReactNode;
}) {
	const [locale, update] = useState(initialLocale);
	useEffect(() => storage.subscribe(value => update(parseLocale(value))), [storage]);
	useEffect(() => {
		document.documentElement.lang = locale;
		// Mirror the extension preference for the next first render in this partition.
		if (storage !== browserStorage) {
			browserStorage.save(locale);
		}
	}, [locale, storage]);
	const value = useMemo<I18n>(
		() => ({
			locale,
			t: messages[locale],
			setLocale(next) {
				update(next);
				storage.save(next);
			},
		}),
		[locale, storage],
	);
	return <LocaleContext value={value}>{children}</LocaleContext>;
}
