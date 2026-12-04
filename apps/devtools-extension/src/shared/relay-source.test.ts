import { afterEach, expect, it, vi } from "vitest";
import { isRelaySource } from "./relay-source.ts";

afterEach(() => vi.unstubAllGlobals());

it.each(["https://example.test", "null"])(
	"requires an own-window message for origin %s",
	origin => {
		vi.stubGlobal("window", { origin });
		expect(isRelaySource({ source: window, origin })).toBe(true);
		expect(isRelaySource({ source: null, origin })).toBe(false);
		expect(isRelaySource({ source: window, origin: "https://other.example.test" })).toBe(false);
	},
);
