import { expect, test } from "vitest";
import { createTap, type BridgeTapEvent } from "./tap.ts";

test("buffers events until a subscriber attaches, then replays them", () => {
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppInit" });
	tap.emit({ direction: "in", kind: "event", name: "VKWebAppUpdateConfig" });

	const seen: BridgeTapEvent[] = [];
	tap.subscribe(event => seen.push(event));

	expect(seen.map(e => e.name)).toEqual(["VKWebAppInit", "VKWebAppUpdateConfig"]);
	expect(tap.drain().map(e => e.name)).toEqual(["VKWebAppInit", "VKWebAppUpdateConfig"]);
});

test("every subscriber receives the history, whichever attaches first", () => {
	// Two collectors on one page (the dev-server inject and the extension's
	// MAIN-world relay) race for the handle; the loser used to see only the
	// traffic after its own subscribe, so a loader's early send went
	// missing while its response arrived as an orphan.
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppInit" });
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppGetUserInfo" });

	const first: BridgeTapEvent[] = [];
	tap.subscribe(event => first.push(event));
	tap.emit({ direction: "in", kind: "response", name: "VKWebAppGetUserInfoResult" });

	const second: BridgeTapEvent[] = [];
	tap.subscribe(event => second.push(event));

	expect(first.map(e => e.name)).toEqual([
		"VKWebAppInit",
		"VKWebAppGetUserInfo",
		"VKWebAppGetUserInfoResult",
	]);
	expect(second.map(e => e.name)).toEqual([
		"VKWebAppInit",
		"VKWebAppGetUserInfo",
		"VKWebAppGetUserInfoResult",
	]);
});

test("an event emitted from inside a replay lands after the replay, in order", () => {
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });

	const seen: string[] = [];
	tap.subscribe(event => {
		seen.push(event.name);
		if (event.name === "a") {
			tap.emit({ direction: "out", kind: "send", name: "live" });
		}
	});

	expect(seen).toEqual(["a", "b", "live"]);
});

test("assigns sequential ids so a response can pair with its send", () => {
	const tap = createTap();
	const seen: BridgeTapEvent[] = [];
	tap.subscribe(e => seen.push(e));

	const sendId = tap.emit({
		direction: "out",
		kind: "send",
		name: "VKWebAppGetUserInfo",
	});
	tap.emit({
		direction: "in",
		kind: "response",
		name: "VKWebAppGetUserInfo",
		reqId: sendId,
		ok: true,
	});

	if (seen[0] === undefined || seen[1] === undefined) {
		throw new Error("expected a send and a response event");
	}
	expect(seen[1].reqId).toBe(seen[0].id);
	expect(seen[1].reqId).toBe(sendId);
});

test("buffer is bounded and drops the oldest events", () => {
	const tap = createTap(3);
	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });
	tap.emit({ direction: "out", kind: "send", name: "c" });
	tap.emit({ direction: "out", kind: "send", name: "d" });

	expect(tap.drain().map(e => e.name)).toEqual(["b", "c", "d"]);
});

test("the ring keeps rolling after a subscriber attached", () => {
	const tap = createTap(2);
	const seen: BridgeTapEvent[] = [];
	tap.subscribe(e => seen.push(e));

	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });
	tap.emit({ direction: "out", kind: "send", name: "c" });

	expect(seen.map(e => e.name)).toEqual(["a", "b", "c"]);
	// a collector attaching now replays the recent past, not an empty log
	expect(tap.drain().map(e => e.name)).toEqual(["b", "c"]);
});

test("unsubscribe stops delivery", () => {
	const tap = createTap();
	const seen: BridgeTapEvent[] = [];
	const off = tap.subscribe(e => seen.push(e));
	off();
	tap.emit({ direction: "out", kind: "send", name: "a" });

	expect(seen).toEqual([]);
});
