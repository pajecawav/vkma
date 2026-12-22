import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClientInfo, WireEvent } from "../shared/protocol.ts";
import { McpQueries } from "./mcp-query.ts";
import { bounded, bytes, redact, RESPONSE_BYTES, safeUrl } from "./mcp-redact.ts";
import { DevtoolsStore } from "./store.ts";

const client = (clientId = "a", sessionId = "s"): ClientInfo => ({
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
const event = (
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
function fixture() {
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
	afterEach(() => vi.useRealTimers());
	it("does not copy unexpected source fields or search raw/over-budget payloads", () => {
		const { store, mcp } = fixture();
		const raw = { ...event(), unexpectedCredential: "private" };
		store.pushEvents("a", [raw]);
		expect(JSON.stringify(mcp.query({ clientId: "a", includePayload: true }))).not.toContain(
			"private",
		);
		expect(store.snapshotEvents()[0]).toHaveProperty("unexpectedCredential", "private");
		store.pushEvents("a", [
			event({
				payload: Object.fromEntries(
					Array.from({ length: 40 }, (_, i) => [`field${i}`, "needle".repeat(90)]),
				),
			}),
		]);
		expect(result(mcp.query({ clientId: "a", query: "needle" })).events).toEqual([]);
	});
	it("keeps retention metadata bounded to registered clients", () => {
		const { store } = fixture();
		for (let i = 0; i < 80; i++) {
			store.touchClient({
				...client(`offline-${i}`),
				connectedAt: i,
				lastSeenAt: Date.now() - 20_000,
			});
		}
		expect(store.listClients()).toHaveLength(24);
		expect(store.retentionOf("offline-0")).toBeUndefined();
		store.deleteClients(["offline-79"]);
		expect(store.retentionOf("offline-79")).toBeUndefined();
	});
	it("keeps large registry previews from obscuring client discovery", () => {
		const { store, mcp } = fixture();
		for (let i = 0; i < 24; i++) {
			store.touchClient({
				...client(i === 0 ? "a" : `client-${i}`),
				lastSeenAt: Date.now() + 1,
				launchParams: Object.fromEntries(
					Array.from({ length: 40 }, (_, n) => [`vk_test_${n}`, "ü".repeat(512)]),
				),
			});
		}
		const listed = mcp.list({});
		expect(listed).toMatchObject({
			status: "ok",
			clients: expect.arrayContaining([
				expect.objectContaining({ clientId: "a", truncated: true }),
			]),
		});
		expect((listed as { clients: unknown[] }).clients).toHaveLength(24);
		expect(bytes(listed)).toBeLessThanOrEqual(RESPONSE_BYTES);
	});
	it("waits for retained/future matches, ignoring nonmatches and other clients", async () => {
		vi.useFakeTimers();
		const { store, mcp } = fixture();
		const input = {
			clientId: "a",
			runId: store.runId,
			sessionId: "s",
			afterSeq: 0,
			name: "wanted",
		};
		const waiting = mcp.wait(input);
		store.touchClient(client("b"));
		store.pushEvents("b", [event({ name: "wanted" })]);
		store.pushEvents("a", [event()]);
		store.pushEvents("a", [event({ name: "wanted" })]);
		expect(await waiting).toMatchObject({
			status: "matched",
			nextAfterSeq: 3,
			events: [{ seq: 3 }],
		});
		expect(await mcp.wait(input)).toMatchObject({ status: "matched" });
		expect(vi.getTimerCount()).toBe(0);
	});
	it("cleans waiters on timeout/reset/history loss and rejects future watermarks", async () => {
		vi.useFakeTimers();
		const { store, mcp } = fixture();
		const input = { clientId: "a", runId: store.runId, sessionId: "s", afterSeq: 0 };
		const timed = mcp.wait({ ...input, timeoutMs: 12 });
		await vi.advanceTimersByTimeAsync(12);
		expect(await timed).toMatchObject({ status: "timeout" });
		expect(await mcp.wait({ ...input, runId: "old" })).toEqual({ status: "reset" });
		expect(await mcp.wait({ ...input, sessionId: "old" })).toEqual({ status: "reset" });
		const reset = mcp.wait(input);
		store.touchClient({ ...client("a", "new"), lastSeenAt: Date.now() + 1 });
		expect(await reset).toEqual({ status: "reset" });
		const lost = mcp.wait({ ...input, sessionId: "new", name: "never" });
		store.pushEvents(
			"a",
			Array.from({ length: 501 }, () => event()),
		);
		expect(await lost).toEqual({ status: "history-loss" });
		expect(await mcp.wait({ ...input, sessionId: "new" })).toEqual({ status: "history-loss" });
		expect(vi.getTimerCount()).toBe(0);
		expect(() => mcp.wait({ ...input, sessionId: "new", afterSeq: 1000 })).toThrow();
		expect(() => mcp.wait({ ...input, timeoutMs: 30001 })).toThrow();
		expect(await mcp.wait(input, "b")).toEqual({ status: "forbidden" });
	});
	it("caps concurrent waits without leaking observers and handles byte overflow", async () => {
		vi.useFakeTimers();
		const { store, mcp } = fixture();
		const input = { clientId: "a", runId: store.runId, sessionId: "s", afterSeq: 0 };
		const waits = Array.from({ length: 32 }, () => mcp.wait(input));
		expect(await mcp.wait(input)).toEqual({ status: "waiter-limit" });
		store.pushEvents("a", [event({ payload: "x".repeat(9 * 1024 * 1024) })]);
		expect(
			(await Promise.all(waits)).every(v => JSON.stringify(v).includes("history-loss")),
		).toBe(true);
		expect(vi.getTimerCount()).toBe(0);
		const next = mcp.wait({ ...input, afterSeq: store.lastSeq, timeoutMs: 1 });
		await vi.advanceTimersByTimeAsync(1);
		expect(await next).toMatchObject({ status: "timeout" });
	});
	it("rechecks after subscription, pages wait matches and releases observers on deletion", async () => {
		vi.useFakeTimers();
		const { store, mcp } = fixture();
		const subscribe = store.onChange.bind(store);
		vi.spyOn(store, "onChange").mockImplementationOnce(listener => {
			// A row arriving between the first read and subscription must not vanish.
			store.pushEvents("a", [event()]);
			return subscribe(listener);
		});
		const input = { clientId: "a", runId: store.runId, sessionId: "s", afterSeq: 0 };
		expect(await mcp.wait(input)).toMatchObject({ status: "matched" });
		expect(vi.getTimerCount()).toBe(0);
		store.pushEvents("a", [event(), event()]);
		expect(await mcp.wait({ ...input, limit: 1 })).toMatchObject({
			nextAfterSeq: 1,
			events: [{ seq: 1 }],
		});
		expect(await mcp.wait({ ...input, afterSeq: 1, limit: 1 })).toMatchObject({
			nextAfterSeq: 2,
		});
		const waiting = mcp.wait({ ...input, afterSeq: 3 });
		store.deleteClients(["a"], Date.now() + 16_000);
		expect(await waiting).toEqual({ status: "unknown-client" });
		expect(vi.getTimerCount()).toBe(0);
	});
	it("pins the per-client tail before filtering and paging", () => {
		const { store, mcp } = fixture();
		store.touchClient(client("b"));
		store.pushEvents("a", [event(), event(), event({ name: "Other" }), event()]);
		store.pushEvents("b", [event()]);
		const input = { clientId: "a", tail: 3, name: "Get", limit: 1 };
		const { events, cursor } = result(mcp.query(input));
		expect(events.map(row => row.seq)).toEqual([2]);
		store.pushEvents("a", [event()]);
		expect(mcp.query({ ...input, cursor })).toMatchObject({
			events: [{ seq: 4 }],
			cursor: null,
		});
		expect(() => mcp.query({ ...input, tail: 2, cursor })).toThrow("Cursor does not match");
		expect(() => mcp.query({ ...input, tail: 0 })).toThrow("Invalid tail");
	});
	it("detects same-timestamp session resets and foreign-run cursors", () => {
		const { store, mcp } = fixture();
		store.pushEvents("a", [event(), event()]);
		const page = result(mcp.query({ clientId: "a", limit: 1 }));
		const next = fixture();
		expect(next.mcp.query({ clientId: "a", limit: 1, cursor: page.cursor })).toEqual({
			status: "reset",
		});
		const previous = store.getClient("a")!;
		store.touchClient({ ...previous, sessionId: "next" });
		expect(mcp.query({ clientId: "a", limit: 1, cursor: page.cursor })).toEqual({
			status: "reset",
		});
	});
	it("inspects same-client requests with duration, context and error responses", () => {
		const { store, mcp } = fixture();
		store.touchClient(client("b"));
		store.pushEvents("a", [event({ kind: "event" }), event({ id: 8, ts: 10 })]);
		store.pushEvents("b", [event({ kind: "response", reqId: 8, ts: 15 })]);
		expect(mcp.request({ clientId: "a", requestSeq: 2 })).toMatchObject({
			status: "unanswered-observed",
			response: null,
		});
		store.pushEvents("a", [event({ kind: "response", reqId: 8, ts: 20, ok: false })]);
		expect(
			mcp.request({ clientId: "a", requestSeq: 2, contextBefore: 1, contextAfter: 1 }),
		).toMatchObject({
			status: "answered",
			request: { seq: 2 },
			response: { seq: 4, ok: false },
			durationMs: 10,
			context: [{ seq: 1 }, { seq: 4 }],
		});
		expect(mcp.request({ clientId: "a", requestSeq: 4 })).toEqual({ status: "wrong-kind" });
		expect(mcp.request({ clientId: "a", requestSeq: 3 })).toEqual({
			status: "missing-request",
		});
		expect(mcp.request({ clientId: "a", requestSeq: 2, sessionId: "old" })).toEqual({
			status: "reset",
		});
		expect(mcp.request({ clientId: "a", requestSeq: 2, runId: "old" })).toEqual({
			status: "reset",
		});
		expect(mcp.request({ clientId: "a", requestSeq: 2 }, "b")).toEqual({ status: "forbidden" });
		expect(mcp.request({ clientId: "unknown", requestSeq: 2 })).toEqual({
			status: "unknown-client",
		});
		expect(() => mcp.request({ clientId: "a", requestSeq: 0 })).toThrow();
		expect(() => mcp.request({ clientId: "a", requestSeq: 2, contextAfter: 11 })).toThrow();
		expect(JSON.stringify(mcp.request({ clientId: "a", requestSeq: 2 }))).not.toContain(
			"private",
		);
		store.pushEvents(
			"a",
			Array.from({ length: 501 }, () => event()),
		);
		expect(mcp.request({ clientId: "a", requestSeq: 2 })).toEqual({ status: "history-loss" });
	});
	it("pairs successful responses only after the send in the current session", () => {
		const { store, mcp } = fixture();
		store.pushEvents("a", [
			event({ ts: 20 }),
			event({ kind: "response", reqId: 1, ts: 15, ok: true }),
		]);
		expect(mcp.request({ clientId: "a", requestSeq: 1 })).toMatchObject({
			status: "answered",
			response: { ok: true },
			durationMs: null,
		});
		store.touchClient({ ...store.getClient("a")!, sessionId: "new" });
		store.pushEvents("a", [
			event({ kind: "response", reqId: 1 }),
			event(),
			event({ kind: "response", reqId: 1, ts: 25, ok: true }),
		]);
		expect(mcp.request({ clientId: "a", requestSeq: 1 })).toEqual({
			status: "missing-request",
		});
		expect(mcp.request({ clientId: "a", requestSeq: 4 })).toMatchObject({
			status: "answered",
			response: { seq: 5 },
			durationMs: 15,
		});
	});
	it("bounds request detail and context even with huge nested payloads", () => {
		const { store, mcp } = fixture();
		store.pushEvents(
			"a",
			Array.from({ length: 30 }, (_, id) =>
				event({
					id,
					payload: Object.fromEntries(
						Array.from({ length: 12 }, (_, i) => [i, "z".repeat(500)]),
					),
				}),
			),
		);
		const response = mcp.request({
			clientId: "a",
			requestSeq: 15,
			contextBefore: 10,
			contextAfter: 10,
		});
		expect(bytes(response)).toBeLessThanOrEqual(RESPONSE_BYTES);
		expect(response).toHaveProperty("request.seq", 15);
		expect(response).toHaveProperty("contextTruncated", true);
	});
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
		value["cycle"] = value;
		const copy = JSON.stringify(redact(value));
		expect(copy).not.toContain("private");
		expect(copy).not.toContain("user:pass");
		expect(copy).toContain("[circular]");
		expect(redact({ big: 1n, map: new Map([["access_token", "private"]]) })).toEqual({
			big: "[unserializable]",
			map: "[unserializable]",
		});
		expect(value["Authorization"]).toBe("private");
		expect(safeUrl(client().url)).not.toContain("code=");
		expect(
			JSON.stringify(
				redact({
					apiKey: "private",
					refreshToken: "private",
					url: "wss://user:private@example.com",
					nestedUrl:
						"https://example.com?referrer=https%3A%2F%2Fuser%3Aprivate%40nested.test",
				}),
			),
		).not.toContain("private");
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
