import type { WireEvent } from "@vkma.dev/protocol";
import { describe, expect, it } from "vitest";
import { absorbEvents } from "./absorb.ts";

const event = (runId: string | undefined, seq: number): WireEvent =>
	({
		id: seq,
		ts: seq,
		clientId: "c",
		direction: "out",
		kind: "send",
		name: "VKWebAppGetUserInfo",
		seq,
		runId,
	}) as WireEvent;

describe("absorbEvents", () => {
	it("dedupes by seq within one run and keeps chronological order", () => {
		const state = absorbEvents([event("r", 1), event("r", 2)], [event("r", 2), event("r", 3)]);
		expect(state.map(event => event.seq)).toEqual([1, 2, 3]);
	});

	it("resets on a new run: the restarted store's seq reassignment never mixes", () => {
		const state = absorbEvents([event("old", 1), event("old", 2)], [event("new", 1)]);
		expect(state.map(event => event.runId)).toEqual(["new"]);
		// and the next batches keep accumulating into the new run
		const next = absorbEvents(state, [event("new", 2)]);
		expect(next.map(event => event.seq)).toEqual([1, 2]);
	});

	it("keeps the previous state when a batch is empty", () => {
		const state = absorbEvents([event("r", 1)], []);
		expect(state).toHaveLength(1);
	});

	it("treats a runId-less collecting side as one legacy epoch, not a drop", () => {
		// a dev server still holding the pre-epoch plugin in memory
		const state = absorbEvents(
			[event(undefined, 1), event(undefined, 2)],
			[event(undefined, 2), event(undefined, 3)],
		);
		expect(state.map(item => item.seq)).toEqual([1, 2, 3]);
		// its events never mix with a real run's
		const upgraded = absorbEvents(state, [event("r", 1)]);
		expect(upgraded.map(item => item.runId)).toEqual(["r"]);
	});
});

describe("absorbEvents: the replay floor", () => {
	const floor = { runId: "r", seq: 4 };

	it("takes the snapshot batch wholesale, however it is merged", () => {
		// the snapshot is the ring itself: nothing in it is "dead"
		const snapshot = [event("r", 3), event("r", 4)];
		expect(absorbEvents([], snapshot)).toEqual(snapshot);
	});

	it("never resurrects a replayed event the snapshot no longer holds", () => {
		// A reload: the node purged seq 1-2 from the ring on the session
		// reset, but the timeline stream's replay window still carries
		// them. The post-reset snapshot holds 3-4 at seq 4; the stream
		// replays its whole window on subscribe.
		const snapshot = absorbEvents([], [event("r", 3), event("r", 4)]);
		const replayed = [event("r", 1), event("r", 2), event("r", 3)];
		const state = absorbEvents(snapshot, replayed, floor);
		expect(state.map(event => event.seq)).toEqual([3, 4]);
	});

	it("absorbs events written after the snapshot, however they arrive", () => {
		// the snapshot+subscribe gap and the live tail both land above the floor
		const snapshot = absorbEvents([], [event("r", 3)]);
		const state = absorbEvents(snapshot, [event("r", 4), event("r", 5)], {
			runId: "r",
			seq: 3,
		});
		expect(state.map(event => event.seq)).toEqual([3, 4, 5]);
	});

	it("drops an evicted old event the stream still replays", () => {
		// the ring's byte budget evicted seq 1 while the stream window kept it
		const snapshot = absorbEvents([], [event("r", 2), event("r", 3)]);
		const state = absorbEvents(snapshot, [event("r", 1)], floor);
		expect(state.map(event => event.seq)).toEqual([2, 3]);
	});

	it("floors the snapshot's run only: a new run's low seqs are its own", () => {
		// the old run's floor must not swallow the restarted store's first events
		const state = absorbEvents([], [event("new", 1), event("new", 2)], floor);
		expect(state.map(event => event.seq)).toEqual([1, 2]);
	});
});
