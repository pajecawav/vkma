import { expect, test } from "vitest";
import { createTap, type BridgeTapEvent } from "./tap.ts";

const names = (events: BridgeTapEvent[]) => events.map(event => event.name);

test("subscribe delivers only what is emitted after it, whoever subscribes", () => {
	// onSend/onEvent ride on this: a subscriber never sees the past.
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppInit" });

	const first: BridgeTapEvent[] = [];
	tap.subscribe(event => first.push(event));
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppGetUserInfo" });

	const second: BridgeTapEvent[] = [];
	tap.subscribe(event => second.push(event));
	tap.emit({ direction: "in", kind: "response", name: "VKWebAppGetUserInfoResult" });

	expect(names(first)).toEqual(["VKWebAppGetUserInfo", "VKWebAppGetUserInfoResult"]);
	expect(names(second)).toEqual(["VKWebAppGetUserInfoResult"]);
});

test("drain returns a copy of the ring, oldest first, and never clears it", () => {
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });
	tap.subscribe(() => {});
	tap.emit({ direction: "out", kind: "send", name: "c" });

	expect(names(tap.drain())).toEqual(["a", "b", "c"]);
	expect(names(tap.drain())).toEqual(["a", "b", "c"]);
});

test("a late collector catches up: subscribe, then drain, is the whole story in order", () => {
	// The dev-server inject and the extension's relay share one page and
	// race for the handle. Whoever loses used to start mid-story: a
	// loader's early send missing, its response an orphan.
	const tap = createTap();
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppInit" });
	tap.emit({ direction: "out", kind: "send", name: "VKWebAppGetUserInfo" });

	const relay: BridgeTapEvent[] = [];
	tap.subscribe(event => relay.push(event));
	tap.emit({ direction: "in", kind: "response", name: "VKWebAppGetUserInfoResult" });

	const collector: BridgeTapEvent[] = [];
	tap.subscribe(event => collector.push(event));
	for (const event of tap.drain()) {
		collector.push(event);
	}

	expect(names(relay)).toEqual(["VKWebAppGetUserInfoResult"]);
	expect(names(collector)).toEqual([
		"VKWebAppInit",
		"VKWebAppGetUserInfo",
		"VKWebAppGetUserInfoResult",
	]);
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

test("ring is bounded and drops the oldest events", () => {
	const tap = createTap(3);
	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });
	tap.emit({ direction: "out", kind: "send", name: "c" });
	tap.emit({ direction: "out", kind: "send", name: "d" });

	expect(names(tap.drain())).toEqual(["b", "c", "d"]);
});

test("the ring keeps rolling after a subscriber attached", () => {
	const tap = createTap(2);
	const seen: BridgeTapEvent[] = [];
	tap.subscribe(e => seen.push(e));

	tap.emit({ direction: "out", kind: "send", name: "a" });
	tap.emit({ direction: "out", kind: "send", name: "b" });
	tap.emit({ direction: "out", kind: "send", name: "c" });

	expect(names(seen)).toEqual(["a", "b", "c"]);
	// a collector catching up now reads the recent past, not an empty log
	expect(names(tap.drain())).toEqual(["b", "c"]);
});

test("limit 0 retains nothing and still delivers live", () => {
	const tap = createTap(0);
	const seen: BridgeTapEvent[] = [];
	tap.subscribe(e => seen.push(e));
	tap.emit({ direction: "out", kind: "send", name: "a" });

	expect(names(seen)).toEqual(["a"]);
	expect(tap.drain()).toEqual([]);
});

test("unsubscribe stops delivery", () => {
	const tap = createTap();
	const seen: BridgeTapEvent[] = [];
	const off = tap.subscribe(e => seen.push(e));
	off();
	tap.emit({ direction: "out", kind: "send", name: "a" });

	expect(seen).toEqual([]);
});
