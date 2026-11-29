/**
 * Pure tap machinery: a tiny fan-out hub with a bounded replay ring,
 * detached from vk-bridge so it is unit-testable and tree-shakeable.
 *
 * The bridge wrapper always emits into the tap. The ring is the last
 * `limit` events of the page, kept whether or not anyone listens, and
 * EVERY subscriber replays it on attach, oldest first, then streams live.
 * Several collectors may share one page (the dev-server inject, the
 * browser extension's relay, the inspector) and race for the handle; a
 * first-come buffer handed the early traffic to the winner and left the
 * losers a log that starts mid-story (a loader's send missing, its
 * response an orphan). With no collector attached (production) the ring
 * fills once and every later emit costs a dropped-head push.
 */

export interface BridgeTapEvent {
	/** Monotonic within a page load; pairs a `response` with its `send`. */
	id: number;
	ts: number;
	/** `out`, the app called send; `in`, VK sent something to the app. */
	direction: "out" | "in";
	/** `send` (out), `response` (in, paired), `event` (in, unsolicited). */
	kind: "send" | "response" | "event";
	name: string;
	payload?: unknown;
	/** Response pairing: the id of the originating `send` event. */
	reqId?: number;
	/** Only for `response`: whether the promise resolved or rejected. */
	ok?: boolean;
}

export interface BridgeTap {
	emit(event: Omit<BridgeTapEvent, "id" | "ts"> & { ts?: number }): number;
	/**
	 * Replays the ring to `listener` (oldest first, synchronously), then
	 * delivers every later event. A listener that emits while its own
	 * replay runs still sees that event, after the replay.
	 */
	subscribe(listener: (event: BridgeTapEvent) => void): () => void;
	/** The ring's current contents, oldest first. A copy; never drains. */
	drain(): BridgeTapEvent[];
}

const DEFAULT_BUFFER_LIMIT = 500;

export function createTap(limit: number = DEFAULT_BUFFER_LIMIT): BridgeTap {
	let nextId = 0;
	const ring: BridgeTapEvent[] = [];
	const listeners = new Set<(event: BridgeTapEvent) => void>();

	function push(event: BridgeTapEvent): void {
		if (ring.length >= limit) {
			ring.shift();
		}
		ring.push(event);
	}

	return {
		emit(partial) {
			const event: BridgeTapEvent = {
				...partial,
				id: ++nextId,
				ts: partial.ts ?? Date.now(),
			};
			push(event);
			for (const listener of listeners) {
				listener(event);
			}
			return event.id;
		},
		subscribe(listener) {
			// Live events must not overtake the replay or get lost in it, so
			// the listener joins the fan-out behind a gate: whatever arrives
			// during the replay is held and released once it is over.
			let replaying = true;
			const held: BridgeTapEvent[] = [];
			const gated = (event: BridgeTapEvent): void => {
				if (replaying) {
					held.push(event);
					return;
				}
				listener(event);
			};
			listeners.add(gated);
			// A snapshot, not the live ring: a listener emitting from inside
			// its own replay must not have that event read back to it here
			// as well (it arrives through the gate below).
			const replay = ring.slice();
			for (const event of replay) {
				listener(event);
			}
			replaying = false;
			for (const event of held) {
				listener(event);
			}
			return () => {
				listeners.delete(gated);
			};
		},
		drain() {
			return [...ring];
		},
	};
}
