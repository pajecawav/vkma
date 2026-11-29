/**
 * Pure tap machinery: a tiny fan-out hub with a bounded ring of recent
 * events, detached from vk-bridge so it is unit-testable and tree-shakeable.
 *
 * The bridge wrapper always emits into the tap. Two separate surfaces:
 *
 * - `subscribe` delivers what happens AFTER the call, live only. That is
 *   the app-facing contract behind `onSend`/`onEvent`: a subscriber never
 *   sees the past.
 * - `drain` returns a copy of the ring (the last `limit` events) at any
 *   moment and clears nothing. That is the observers' catch-up: a
 *   collector calls `subscribe` and then `drain` in the same turn and
 *   holds the whole story in order (nothing is emitted between two
 *   synchronous calls), whichever of several collectors on one page
 *   attached first. The ring used to be handed to the first subscriber
 *   and dropped: the dev-server inject and the extension's relay raced
 *   for it, and the loser's log started mid-story (a loader's send
 *   missing, its response an orphan).
 *
 * The ring is kept whether or not anyone listens; with no collector
 * attached (production) it fills once and every later emit costs a
 * dropped-head push.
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
	 * Delivers every event emitted after this call. Nothing older: the
	 * ring is read with `drain`, never pushed.
	 */
	subscribe(listener: (event: BridgeTapEvent) => void): () => void;
	/**
	 * The ring's current contents, oldest first: a copy, the ring stays.
	 * An observer's catch-up right after `subscribe`.
	 */
	drain(): BridgeTapEvent[];
}

const DEFAULT_BUFFER_LIMIT = 500;

export function createTap(limit: number = DEFAULT_BUFFER_LIMIT): BridgeTap {
	let nextId = 0;
	const ring: BridgeTapEvent[] = [];
	const listeners = new Set<(event: BridgeTapEvent) => void>();

	return {
		emit(partial) {
			const event: BridgeTapEvent = {
				...partial,
				id: ++nextId,
				ts: partial.ts ?? Date.now(),
			};
			if (limit > 0) {
				if (ring.length >= limit) {
					ring.shift();
				}
				ring.push(event);
			}
			for (const listener of listeners) {
				listener(event);
			}
			return event.id;
		},
		subscribe(listener) {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		drain() {
			return [...ring];
		},
	};
}
