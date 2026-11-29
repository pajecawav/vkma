import { describe, expect, it } from "vitest";
import { ICE_SERVERS } from "./config.ts";

/** The list as an array (its type also allows a lone server object). */
const SERVERS: RTCIceServer[] = Array.isArray(ICE_SERVERS) ? ICE_SERVERS : [ICE_SERVERS];

/** Every URL behind the list, whatever `urls` was given as. */
function urls(): string[] {
	return SERVERS.flatMap(server =>
		typeof server.urls === "string" ? [server.urls] : server.urls,
	);
}

/** `host:port` of a URL. */
function endpoint(url: string): string {
	return url.slice(url.indexOf(":") + 1);
}

/** The registrable domain, coarse on purpose: several names of one
 * operator can be one anycast address. */
function operator(url: string): string {
	return endpoint(url).split(".").slice(-2).join(".");
}

describe("ICE_SERVERS", () => {
	it("is STUN-only: no relay at any value", () => {
		for (const url of urls()) {
			expect(url).toMatch(/^stun:[a-z0-9.-]+:\d+$/);
		}
		for (const server of SERVERS) {
			// A relay needs credentials; there are none to leak.
			expect(server).not.toHaveProperty("username");
			expect(server).not.toHaveProperty("credential");
		}
	});

	it("asks each operator exactly once", () => {
		const names = urls().map(operator);
		expect(new Set(names).size).toBe(names.length);
	});

	it("leaves behind the operators the broker moved away from", () => {
		const names = urls().map(operator);
		expect(names).not.toContain("cloudflare.com");
		expect(names).not.toContain("peerjs.com");
	});
});
