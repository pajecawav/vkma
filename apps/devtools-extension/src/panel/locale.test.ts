import { LOCALE_KEY } from "@vkma.dev/ui";
import { expect, it, vi } from "vitest";
import { localeStorage } from "./locale.ts";

type Listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => void;

const storage = vi.hoisted(() => {
	const listeners = new Set<Listener>();
	return {
		listeners,
		local: {
			get: (key: string) => Promise.resolve({ [key]: "ru" }),
			async set(values: Record<string, unknown>) {
				for (const listener of listeners) {
					listener({ [LOCALE_KEY]: { newValue: values[LOCALE_KEY] } }, "local");
				}
			},
		},
		onChanged: {
			addListener: (listener: Listener) => listeners.add(listener),
			removeListener: (listener: Listener) => listeners.delete(listener),
		},
	};
});

vi.mock("../shared/api.ts", () => ({ api: { storage } }));

it("shares the language across extension panels even if the initial read arrives late", async () => {
	const tab = vi.fn();
	const frame = vi.fn();
	const closeTab = localeStorage.subscribe(tab);
	const closeFrame = localeStorage.subscribe(frame);

	localeStorage.save("en");
	// Deliver both initial reads after the storage change.
	await Promise.resolve();
	expect(tab).toHaveBeenLastCalledWith("en");
	expect(frame).toHaveBeenLastCalledWith("en");

	closeFrame();
	localeStorage.save("ru");
	expect(tab).toHaveBeenLastCalledWith("ru");
	expect(frame).toHaveBeenCalledTimes(1);
	closeTab();
	expect(storage.listeners.size).toBe(0);
});
