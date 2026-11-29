import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RECONNECT_MAX_MS, RECONNECT_MIN_MS } from "../shared/config.ts";
import { InspectPeer } from "./peer.ts";

/**
 * The panel's dial-back to the broker. The broker is ours and restarts
 * on every deploy, and a refused port answers in a millisecond: the
 * delay between attempts is the whole defense. The peerjs module is
 * stubbed; the broker is whatever the test emits.
 */

const { FakePeer, peers } = vi.hoisted(() => {
	type Listener = (value: unknown) => void;

	const peers: FakePeer[] = [];

	class FakePeer {
		public reconnects = 0;
		public destroyed = false;
		readonly #listeners = new Map<string, Set<Listener>>();

		public constructor(public readonly id?: string) {
			peers.push(this);
		}

		public on(event: string, listener: Listener): void {
			const set = this.#listeners.get(event) ?? new Set<Listener>();
			set.add(listener);
			this.#listeners.set(event, set);
		}

		public emit(event: string, value: unknown): void {
			for (const listener of this.#listeners.get(event) ?? []) {
				listener(value);
			}
		}

		public reconnect(): void {
			this.reconnects++;
		}

		public destroy(): void {
			this.destroyed = true;
		}
	}

	return { FakePeer, peers };
});

vi.mock("peerjs", () => ({ default: FakePeer }));

/** What the tests touch on a stubbed Peer. */
interface StubPeer {
	id?: string;
	reconnects: number;
	destroyed: boolean;
	emit(event: string, value: unknown): void;
}

function start() {
	const host = new InspectPeer({
		onStatus: () => {},
		onChannel: () => {},
	});
	host.start("vkma-inspect-panel");
	return { host, peer: peers.at(-1)! as StubPeer };
}

/** The socket drops; returns how long the panel waited before dialing. */
function drop(peer: StubPeer): number {
	const t0 = Date.now();
	peer.emit("disconnected", undefined);
	vi.advanceTimersToNextTimer();
	return Date.now() - t0;
}

describe("InspectPeer dial-back", () => {
	beforeEach(() => {
		vi.useFakeTimers();
		// No jitter: every wait is exactly its bound.
		vi.spyOn(Math, "random").mockReturnValue(0);
	});

	afterEach(() => {
		vi.restoreAllMocks();
		vi.useRealTimers();
	});

	it("never dials the broker on the bare event", () => {
		const { peer } = start();
		peer.emit("disconnected", undefined);
		vi.advanceTimersByTime(RECONNECT_MIN_MS - 1);
		expect(peer.reconnects).toBe(0);
		vi.advanceTimersByTime(1);
		expect(peer.reconnects).toBe(1);
	});

	it("doubles the delay per dropped attempt, capped at the maximum", () => {
		const { peer } = start();
		const waits = Array.from({ length: 6 }, () => drop(peer));
		expect(waits).toEqual([500, 1000, 2000, 4000, 8000, RECONNECT_MAX_MS]);
		expect(peer.reconnects).toBe(6);
	});

	it("starts over once the broker answered", () => {
		const { peer } = start();
		for (let attempt = 0; attempt < 3; attempt++) {
			drop(peer);
		}
		peer.emit("open", peer.id);
		expect(drop(peer)).toBe(RECONNECT_MIN_MS);
	});

	it("a replaced peer no longer speaks for the panel", () => {
		const { host, peer } = start();
		peer.emit("disconnected", undefined);
		host.start("vkma-inspect-panel");
		vi.runAllTimers();
		expect(peer.destroyed).toBe(true);
		expect(peer.reconnects).toBe(0);
	});

	it("a pending dial-back dies with the peer", () => {
		const { host, peer } = start();
		peer.emit("disconnected", undefined);
		host.stopPeer();
		vi.runAllTimers();
		expect(peer.reconnects).toBe(0);
	});
});
