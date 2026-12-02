import { describe, expect, it } from "vitest";
import type { ClientInfo, WireEvent } from "../shared/protocol.ts";
import { McpQueries } from "./mcp-query.ts";
import { bounded, bytes, redact, RESPONSE_BYTES, safeUrl } from "./mcp-redact.ts";
import { DevtoolsStore } from "./store.ts";

export const client = (clientId = "a", sessionId = "s"): ClientInfo => ({
	clientId,
	sessionId,
	connectedAt: Date.now(),
	lastSeenAt: Date.now(),
	ua: "",
	url: "https://user:pass@example.com/app?code=private&vk_app_id=1&sign=private#private",
	platform: "web",
	bridge: true,
	launchParams: { vk_app_id: "1", sign: "private", unknown: "private" },
});
export const event = (
	overrides: Partial<WireEvent> = {},
): Omit<WireEvent, "seq" | "clientId" | "runId"> => ({
	id: 1,
	ts: 10,
	direction: "out",
	kind: "send",
	name: "Get",
	payload: { text: "Hello.*", access_token: "private" },
	...overrides,
});
export function fixture() {
	const store = new DevtoolsStore();
	store.touchClient(client());
	const mcp = new McpQueries(store);
	return { store, mcp };
}
const result = (value: unknown) =>
	value as {
		status: string;
		events: WireEvent[];
		cursor: string | null;
		incompleteHistory: boolean;
	};

describe("MCP bounded queries", () => {
	it("combines filters with literal redacted search and omits payloads by default", () => {
		const { store, mcp } = fixture();
		store.pushEvents("a", [event(), event({ kind: "response", ok: false, ts: 11 })]);
		expect(
			result(
				mcp.query({
					clientId: "a",
					kind: "send",
					name: "Get",
					query: "HELLO.*",
					since: 10,
					until: 10,
				}),
			).events,
		).toHaveLength(1);
		expect(result(mcp.query({ clientId: "a", query: "private" })).events).toHaveLength(0);
		expect(result(mcp.query({ clientId: "a", ok: false })).events).toHaveLength(1);
		expect(result(mcp.query({ clientId: "a" })).events[0]).not.toHaveProperty("payload");
		expect(store.snapshotEvents()[0]!.payload).toHaveProperty("access_token", "private");
	});
	it("never selects an arbitrary client and checks scope first", () => {
		const { mcp } = fixture();
		expect(mcp.query({ clientId: "missing" })).toEqual({ status: "unknown-client" });
		expect(mcp.query({ clientId: "missing" }, "a")).toEqual({ status: "forbidden" });
		for (const input of [
			{},
			{ clientId: "a", limit: 101 },
			{ clientId: "a", limit: 0 },
			{ clientId: "a", query: "[".repeat(513) },
			{ clientId: "a", includePayload: 1 },
			{ clientId: "a", since: 2, until: 1 },
		]) {
			expect(() => mcp.query(input)).toThrow();
		}
	});
	it("pages a stable snapshot without duplicates or new arrivals", () => {
		const { store, mcp } = fixture();
		store.pushEvents(
			"a",
			Array.from({ length: 5 }, (_, id) => event({ id })),
		);
		const first = result(mcp.query({ clientId: "a", limit: 2 }));
		store.pushEvents("a", [event({ id: 100 })]);
		const second = result(mcp.query({ clientId: "a", limit: 2, cursor: first.cursor }));
		const third = result(mcp.query({ clientId: "a", limit: 2, cursor: second.cursor }));
		expect([...first.events, ...second.events, ...third.events].map(e => e.seq)).toEqual([
			1, 2, 3, 4, 5,
		]);
		expect(third.cursor).toBeNull();
		expect(() => mcp.query({ clientId: "a", cursor: "garbage" })).toThrow();
		expect(() => mcp.query({ clientId: "a", limit: 3, cursor: first.cursor })).toThrow();
	});
	it("expires on count/byte eviction and resets across sessions", () => {
		for (const byteEviction of [false, true]) {
			const { store, mcp } = fixture();
			store.pushEvents("a", [event(), event(), event()]);
			const first = result(mcp.query({ clientId: "a", limit: 1 }));
			store.pushEvents(
				"a",
				byteEviction
					? [event({ payload: "x".repeat(9 * 1024 * 1024) })]
					: Array.from({ length: 501 }, () => event()),
			);
			expect(mcp.query({ clientId: "a", limit: 1, cursor: first.cursor })).toEqual({
				status: "expired",
			});
			expect(result(mcp.query({ clientId: "a" })).incompleteHistory).toBe(true);
		}
		const { store, mcp } = fixture();
		store.pushEvents("a", [event(), event()]);
		const first = result(mcp.query({ clientId: "a", limit: 1 }));
		store.touchClient({ ...client("a", "new"), lastSeenAt: Date.now() + 1 });
		store.purgeEvents("a");
		expect(mcp.query({ clientId: "a", limit: 1, cursor: first.cursor })).toEqual({
			status: "reset",
		});
	});
	it("redacts nested credentials, URLs, cycles without mutating and bounds output", () => {
		const value: Record<string, unknown> = {
			Authorization: "private",
			nested: { ID_TOKEN: "private" },
			url: client().url,
		};
		value.cycle = value;
		const copy = JSON.stringify(redact(value));
		expect(copy).not.toContain("private");
		expect(copy).not.toContain("user:pass");
		expect(copy).toContain("[circular]");
		expect(value.Authorization).toBe("private");
		expect(safeUrl(client().url)).not.toContain("code=");
		expect(bytes(bounded("x".repeat(RESPONSE_BYTES)))).toBeLessThanOrEqual(RESPONSE_BYTES);
		const { store, mcp } = fixture();
		store.pushEvents(
			"a",
			Array.from({ length: 100 }, () =>
				event({
					payload: Object.fromEntries(
						Array.from({ length: 100 }, (_, i) => [i, "ü".repeat(1000)]),
					),
				}),
			),
		);
		expect(
			bytes(mcp.query({ clientId: "a", limit: 100, includePayload: true })),
		).toBeLessThanOrEqual(RESPONSE_BYTES);
		expect(JSON.stringify(mcp.list({}))).not.toContain("private");
		expect(mcp.list({}, "other")).toMatchObject({ clients: [] });
	});
});
