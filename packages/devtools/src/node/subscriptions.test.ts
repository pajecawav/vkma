import { expect, test } from "vitest";
import type { WireEvent } from "../shared/protocol.ts";
import { EmbeddedSubscriptions, groupByClient } from "./subscriptions.ts";

test("a session cannot change its scope after binding", () => {
	const subs = new EmbeddedSubscriptions();
	const meta = { id: 1 };
	expect(subs.scopeOf(meta)).toBeUndefined();
	subs.bind(meta, "client-a");
	expect(subs.scopeOf(meta)).toBe("client-a");
	expect(subs.bind(meta, "client-b")).toBe(false);
	expect(subs.bind(meta, null)).toBe(false);
	expect(subs.scopeOf(meta)).toBe("client-a");
	expect(subs.has(meta)).toBe(true);
	expect(subs.has({ id: 2 })).toBe(false);
});

test("later sessions never remove an existing scope", () => {
	const subs = new EmbeddedSubscriptions();
	const meta1 = { id: 1 };
	subs.bind(meta1, "client-a");
	for (let id = 2; id < 100; id++) {
		subs.bind({ id }, null);
	}
	expect(subs.scopeOf(meta1)).toBe("client-a");
	expect(subs.receives(meta1, null)).toBe(false);
});

test("groupByClient splits a mixed-client batch", () => {
	const event = (clientId: string, seq: number): WireEvent => ({
		id: seq,
		ts: seq,
		clientId,
		direction: "out",
		kind: "send",
		name: "VKWebAppGetUserInfo",
		seq,
		runId: "r",
	});
	const groups = groupByClient([event("a", 1), event("b", 2), event("a", 3)]);
	expect([...groups.keys()].toSorted()).toEqual(["a", "b"]);
	expect(groups.get("a")?.map(e => e.seq)).toEqual([1, 3]);
	expect(groups.get("b")?.map(e => e.seq)).toEqual([2]);
});
