import { LOCALE_KEY, type LocaleStorage } from "@vkma.dev/ui";
import { api } from "../shared/api.ts";

// The panel tab, side panel and embedded iframe have separate localStorage
// partitions. Subscribe before reading so a late read can't undo a change.
export const localeStorage: LocaleStorage = {
	subscribe(receive) {
		let reading = true;
		const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
			if (area === "local" && LOCALE_KEY in changes) {
				reading = false;
				receive(changes[LOCALE_KEY]?.newValue);
			}
		};
		api.storage.onChanged.addListener(listener);
		void api.storage.local
			.get(LOCALE_KEY)
			.then(values => {
				if (reading) {
					receive(values[LOCALE_KEY]);
				}
			})
			.catch(() => {});
		return () => {
			reading = false;
			api.storage.onChanged.removeListener(listener);
		};
	},
	save(locale) {
		void api.storage.local.set({ [LOCALE_KEY]: locale }).catch(() => {});
	},
};
