import type { WireEvent } from "@vkma.dev/protocol";

const MAX_EVENTS = 500;

/**
 * Where the snapshot stopped: the run it came from and the store's last
 * assigned seq at that moment. Events of that run at or below `seq` that
 * the snapshot does not hold have left the ring since (or before) it was
 * taken.
 */
export interface SnapshotFloor {
	runId: string;
	seq: number;
}

const key = (event: WireEvent): string => `${event.runId}:${event.seq}`;

/**
 * Absorb a batch into the timeline: dedupe by the globally unique
 * (runId, seq) and keep chronological order. A batch from an unknown run
 * (dev-server restart reassigned seqs) resets the state. A runId-less
 * collecting side (pre-epoch node build, e.g. a dev server still holding
 * the old plugin in memory) forms its own legacy epoch: bare-seq absorb,
 * not a drop.
 *
 * The subscription snapshot sets the floor. A batch that overlaps it
 * cannot restore history the server already purged or evicted. Other
 * runs have their own sequence numbers and do not use that floor.
 */
export function absorbEvents(
	prev: WireEvent[],
	incoming: WireEvent[],
	replayFloor?: SnapshotFloor,
): WireEvent[] {
	const last = incoming.at(-1);
	if (last === undefined) {
		return prev;
	}
	const runId = last.runId;
	const merged = new Map(
		prev.filter(event => event.runId === runId).map(event => [key(event), event]),
	);
	for (const event of incoming) {
		if (
			replayFloor !== undefined &&
			event.runId === replayFloor.runId &&
			event.seq <= replayFloor.seq &&
			!merged.has(key(event))
		) {
			continue;
		}
		merged.set(key(event), event);
	}
	return [...merged.values()].toSorted((a, b) => a.seq - b.seq).slice(-MAX_EVENTS);
}
