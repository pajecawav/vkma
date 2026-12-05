import { describe, expect, it } from "vitest";
import { createSwipeBackManager } from "./swipe-back.ts";

interface Harness {
	sent: string[];
	payloads: unknown[];
	setIndex(index: number | undefined): void;
	setOverride(enabled: boolean | null): void;
	destroy(): void;
}

const make = (options?: { enabled?: boolean; appType?: "standard" | "internal" }): Harness => {
	const sent: string[] = [];
	const payloads: unknown[] = [];
	let index: number | undefined = 0;
	const listeners = new Set<() => void>();
	const manager = createSwipeBackManager({
		bridge: {
			send: async (type: string, data?: unknown) => {
				sent.push(type);
				payloads.push(data);
			},
			subscribe: () => () => {},
		},
		history: {
			get location() {
				return { state: index === undefined ? undefined : { __TSR_index: index } };
			},
			subscribe: listener => {
				listeners.add(listener);
				return () => {
					listeners.delete(listener);
				};
			},
		},
		...options,
	});
	return {
		sent,
		payloads,
		setIndex(next) {
			index = next;
			for (const listener of listeners) {
				listener();
			}
		},
		setOverride: manager.setOverride,
		destroy: manager.destroy,
	};
};

describe("swipe-back manager", () => {
	it("uses SetSwipeSettings for standard apps by default", () => {
		const h = make();
		expect(h.sent).toEqual(["VKWebAppSetSwipeSettings"]);
		expect(h.payloads).toEqual([{ history: true }]);
		h.destroy();
	});

	it("uses Enable/DisableSwipeBack only for internal apps", () => {
		const h = make({ appType: "internal" });
		h.setIndex(1);
		expect(h.sent).toEqual(["VKWebAppEnableSwipeBack", "VKWebAppDisableSwipeBack"]);
		h.destroy();
	});
	it("disables native exit on a pushed entry and enables on the first entry", () => {
		const h = make();
		h.setIndex(1);
		expect(h.payloads.at(-1)).toEqual({ history: false });
		h.setIndex(0);
		expect(h.payloads.at(-1)).toEqual({ history: true });
		expect(h.sent).toEqual([
			"VKWebAppSetSwipeSettings",
			"VKWebAppSetSwipeSettings",
			"VKWebAppSetSwipeSettings",
		]);
	});

	it("enables exit on the first entry", () => {
		const h = make();
		expect(h.payloads).toEqual([{ history: true }]);
	});

	it.each(["standard", "internal"] as const)(
		"hard opt-out never enables for %s apps, whatever the history does",
		appType => {
			const h = make({ enabled: false, appType });
			h.setIndex(3);
			h.setOverride(true);
			expect(h.sent).toEqual([
				appType === "internal" ? "VKWebAppDisableSwipeBack" : "VKWebAppSetSwipeSettings",
			]);
			if (appType === "standard") {
				expect(h.payloads).toEqual([{ history: false }]);
			}
		},
	);

	it("an override replaces the automatic decision, null returns to it", () => {
		const h = make();
		h.setOverride(false);
		expect(h.payloads.at(-1)).toEqual({ history: false });
		h.setIndex(2);
		h.setOverride(null);
		expect(h.payloads.at(-1)).toEqual({ history: false });
		h.setOverride(true);
		const before = h.sent.length;
		h.setIndex(0);
		expect(h.sent).toHaveLength(before);
		expect(h.payloads.at(-1)).toEqual({ history: true });
	});

	it("a foreign entry without state counts as disabled", () => {
		const h = make();
		h.setIndex(undefined);
		expect(h.payloads.at(-1)).toEqual({ history: false });
	});

	it("explicit standard apps send only SetSwipeSettings", () => {
		const h = make({ appType: "standard" });
		h.setIndex(1);
		expect(h.sent).toEqual(["VKWebAppSetSwipeSettings", "VKWebAppSetSwipeSettings"]);
		expect(h.payloads).toEqual([{ history: true }, { history: false }]);
	});
});
