import { runInNewContext } from "node:vm";
import { describe, expect, test, vi } from "vitest";
import { injectSnippet } from "./inject-snippet.ts";

describe("injectSnippet", () => {
	test("without config it sets only the base global", () => {
		const snippet = injectSnippet("/__vkma/");
		expect(snippet).toContain('globalThis.__VKMA_DEVTOOLS_BASE__="/__vkma/"');
		expect(snippet).not.toContain("__VKMA_DEVTOOLS_CONFIG__");
		expect(snippet).not.toContain("__vkmaDevtoolsBridge");
		expect(injectSnippet("/__vkma/", { initiator: false })).toBe(snippet);
		expect(snippet).toContain('"/__vkma/inject.js"');
	});

	test("early capture follows the original ring objects, then hands off to the live collector", () => {
		const unsubscribe = vi.fn();
		const subscribe = vi.fn((_listener: (event: { kind: string }) => void) => unsubscribe);
		const handle = { tap: { subscribe } };
		const page = {
			document: { addEventListener: vi.fn() },
			__vkmaDevtoolsBridge: undefined as typeof handle | undefined,
			__VKMA_EARLY_STACKS__: undefined as (() => WeakMap<object, string>) | undefined,
		};
		Reflect.deleteProperty(page, "__vkmaDevtoolsBridge");
		runInNewContext(injectSnippet("/dev/", { initiator: true }), page);
		page.__vkmaDevtoolsBridge = handle;
		expect(page.__vkmaDevtoolsBridge).toBe(handle);
		const emit = subscribe.mock.calls[0]![0];
		const send = Object.freeze({ kind: "send" });
		const response = Object.freeze({ kind: "response" });
		emit(send);
		emit(response);
		const stacks = page.__VKMA_EARLY_STACKS__!();
		expect(stacks.get(send)).toContain("Error");
		expect(stacks.has(response)).toBe(false);
		expect(unsubscribe).toHaveBeenCalledOnce();
		expect(page.__VKMA_EARLY_STACKS__).toBeUndefined();
		expect(Object.getOwnPropertyDescriptor(page, "__vkmaDevtoolsBridge")?.writable).toBe(true);
	});

	test("fabPosition rides the config global as JSON", () => {
		const snippet = injectSnippet("/__vkma/", { fabPosition: "bottom-left" });
		expect(snippet).toContain(
			`globalThis.__VKMA_DEVTOOLS_CONFIG__=${JSON.stringify({ fabPosition: "bottom-left" })}`,
		);
	});

	test("undefined config values are dropped, not serialized", () => {
		const snippet = injectSnippet("/__vkma/", { fabPosition: undefined });
		expect(snippet).not.toContain("__VKMA_DEVTOOLS_CONFIG__");
		expect(snippet).toBe(injectSnippet("/__vkma/"));
	});

	test("the snippet stays a plain script: no import/export, DOM wait included", () => {
		for (const snippet of [
			injectSnippet("/__vkma/"),
			injectSnippet("/__vkma/", { fabPosition: "bottom" }),
		]) {
			expect(snippet).not.toMatch(/\b(import|export)\b/);
			expect(snippet).toContain("DOMContentLoaded");
		}
	});
});
