import type { ClientInfo, ClientStatus, WireEvent } from "../shared/protocol.ts";

const RING_LIMIT = 500;
/** Byte budget alongside the count cap: the ring keeps the LAST 500 events
 * *and* the newest ~8 MiB; a count-only cap retains multi-megabyte
 * payloads indefinitely (one message, 500 x 2 MB rows). */
const RING_BYTES = 8 * 1024 * 1024;
const CLIENT_ONLINE_TTL_MS = 15_000;
const REGISTRY_CAP = 24;
const EXEC_TIMEOUT_MS = 60_000;

/** Approximate retained size of a wire event, including binary payloads. */
const approxBytes = (event: Omit<WireEvent, "seq" | "clientId" | "runId">): number => {
	if (typeof event?.name !== "string") {
		return Infinity;
	}
	const seen = new WeakSet<object>();
	let binaryBytes = 0;
	try {
		const json = JSON.stringify(event.payload, (_, value: unknown) => {
			if (typeof value === "bigint") {
				return value.toString();
			}
			if (typeof value !== "object" || value === null) {
				return value;
			}
			if (seen.has(value)) {
				return "[reference]";
			}
			seen.add(value);
			if (ArrayBuffer.isView(value) || value instanceof ArrayBuffer) {
				binaryBytes += value.byteLength;
				return null;
			}
			if (value instanceof Map || value instanceof Set) {
				return [...value];
			}
			return value;
		});
		return event.name.length + (json?.length ?? 0) + binaryBytes;
	} catch {
		// If we cannot measure the payload, it must not enter the ring.
		return Infinity;
	}
};

interface PendingExec {
	settle: (result: import("../shared/protocol.ts").ExecResult) => void;
	timer: ReturnType<typeof setTimeout>;
	/** The channel this exec was routed to. An exec-result may settle it
	 * only when it arrives on that same connection (reply correlation
	 * bound to the issuing peer). Undefined for callers that have not
	 * adopted owner binding yet (backwards compatible). */
	owner?: unknown;
	clientId?: string;
}

/**
 * Node-side state: a ring buffer of bridge events, the connected-client
 * registry (heartbeat-stale clients turn offline, entries capped), and
 * pending execute round-trips.
 */
export class DevtoolsStore {
	private events: WireEvent[] = [];
	private eventsBytes = 0;
	private readonly eventSizes = new WeakMap<WireEvent, number>();
	private seq = 0;
	/**
	 * Instance epoch, stamped on every event: the extension's host store
	 * dies with its page, so a reload restarts `seq`; consumers dedupe
	 * by (runId, seq) and treat other runs' events as ghosts.
	 */
	public readonly runId = crypto.randomUUID();
	private readonly clients = new Map<string, ClientInfo>();
	private readonly pendingExecs = new Map<number, PendingExec>();
	private execCounter = 0;
	private readonly retention = new Map<
		string,
		{ sessionId: string; startSeq: number; droppedThrough: number }
	>();
	private readonly listeners = new Set<() => void>();

	/** Bounded synchronous notifications, after mutations/trim. No event queue. */
	public onChange(listener: () => void): () => void {
		if (this.listeners.size >= 32) {
			throw new Error("Too many store observers");
		}
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	private changed(): void {
		for (const listener of this.listeners) {
			listener();
		}
	}

	/** Only current registry entries have metadata; old client ids never accumulate. */
	public retentionOf(
		clientId: string,
	): Readonly<{ sessionId: string; startSeq: number; droppedThrough: number }> | undefined {
		return this.retention.get(clientId);
	}

	/** @returns true if the registry changed (caller broadcasts). */
	public touchClient(info: ClientInfo): boolean {
		const existing = this.clients.get(info.clientId);
		if (
			existing &&
			existing.lastSeenAt === info.lastSeenAt &&
			existing.sessionId === info.sessionId
		) {
			return false;
		}
		if (existing === undefined && this.clients.size >= REGISTRY_CAP) {
			// At the cap, make room the way listClients always did:
			// oldest offline entry first. If every slot is online (the
			// documented attack shape: one connection minting fresh ids
			// with fresh timestamps), the newcomer is refused: the
			// registry must stay bounded regardless of online state.
			const now = Date.now();
			let oldestOffline: { id: string; connectedAt: number } | undefined;
			for (const [id, candidate] of this.clients) {
				if (now - candidate.lastSeenAt <= CLIENT_ONLINE_TTL_MS) {
					continue; // online slots are shielded
				}
				if (
					oldestOffline === undefined ||
					candidate.connectedAt < oldestOffline.connectedAt
				) {
					oldestOffline = { id, connectedAt: candidate.connectedAt };
				}
			}
			if (oldestOffline === undefined) {
				return false;
			}
			this.clients.delete(oldestOffline.id);
			this.retention.delete(oldestOffline.id);
		}
		if (existing?.sessionId !== info.sessionId) {
			this.retention.set(info.clientId, {
				sessionId: info.sessionId,
				startSeq: this.seq,
				droppedThrough: 0,
			});
		}
		this.clients.set(info.clientId, {
			...info,
			// connectedAt anchors the registry order and the "connected N
			// ago" label; within one session it is first-seen, whatever the
			// collector stamps on its heartbeats.
			connectedAt:
				existing !== undefined && existing.sessionId === info.sessionId
					? existing.connectedAt
					: info.connectedAt,
		});
		this.changed();
		return true;
	}

	/** A page reload: the client's previous session history is dead. */
	public purgeEvents(clientId: string): void {
		this.events = this.events.filter(event => {
			if (event.clientId !== clientId) {
				return true;
			}
			this.eventsBytes -= this.eventSizes.get(event) ?? 0;
			const retention = this.retention.get(clientId);
			if (retention && event.seq > retention.startSeq) {
				retention.droppedThrough = Math.max(retention.droppedThrough, event.seq);
			}
			return false;
		});
		this.changed();
	}

	/**
	 * Clients leave the registry on cap pressure alone; a background tab's
	 * heartbeat is throttled by Chrome and would flap them offline/online
	 * as disappear/reappear. They are marked offline past the heartbeat TTL
	 * instead, and only dropped when the registry outgrows its cap (oldest
	 * offline first).
	 */
	public listClients(now = Date.now()): ClientStatus[] {
		const statuses = [...this.clients.values()]
			.map(info =>
				Object.assign({}, info, {
					online: now - info.lastSeenAt <= CLIENT_ONLINE_TTL_MS,
				}),
			)
			.toSorted((a, b) => {
				if (a.online !== b.online) {
					return a.online ? -1 : 1;
				}
				return a.connectedAt - b.connectedAt;
			});
		if (statuses.length > REGISTRY_CAP) {
			const keepOnline = new Set(
				statuses.filter(status => status.online).map(status => status.clientId),
			);
			let overflow = statuses.length - REGISTRY_CAP;
			for (const status of statuses) {
				if (overflow === 0) {
					break;
				}
				if (!status.online && !keepOnline.has(status.clientId)) {
					this.clients.delete(status.clientId);
					this.retention.delete(status.clientId);
					overflow--;
				}
			}
			return statuses.filter(status => this.clients.has(status.clientId));
		}
		return statuses;
	}

	/**
	 * Manual registry cleanup (the Clients tab's delete affordance):
	 * removes entries by id, skipping ONLINE clients: deleting an
	 * offline-but-alive client is temporary (its next hello re-registers),
	 * but deleting a live one would silently drop its traffic for up to a
	 * heartbeat. Timeline events are NOT touched: the ledger is history,
	 * the registry is hygiene.
	 * @returns the ids actually removed.
	 */
	public deleteClients(clientIds: readonly string[], now = Date.now()): string[] {
		const removed: string[] = [];
		for (const id of clientIds) {
			const client = this.clients.get(id);
			if (client === undefined) {
				continue;
			}
			if (now - client.lastSeenAt <= CLIENT_ONLINE_TTL_MS) {
				continue;
			}
			this.clients.delete(id);
			this.retention.delete(id);
			removed.push(id);
		}
		if (removed.length > 0) {
			this.changed();
		}
		return removed;
	}

	public getClient(clientId: string): ClientInfo | undefined {
		return this.clients.get(clientId);
	}

	/** Assigns global seq numbers; drops events from unknown clients. */
	public pushEvents(
		clientId: string,
		events: Omit<WireEvent, "seq" | "clientId" | "runId">[],
	): WireEvent[] {
		if (!this.clients.has(clientId)) {
			return [];
		}
		const stamped: WireEvent[] = [];
		for (const event of events) {
			const size = approxBytes(event);
			if (!Number.isFinite(size)) {
				continue;
			}
			const row = { ...event, clientId, seq: ++this.seq, runId: this.runId };
			stamped.push(row);
			this.events.push(row);
			this.eventSizes.set(row, size);
			this.eventsBytes += size;
		}
		while (this.events.length > RING_LIMIT || this.eventsBytes > RING_BYTES) {
			const dropped = this.events.shift();
			if (dropped === undefined) {
				break;
			}
			this.eventsBytes -= this.eventSizes.get(dropped) ?? 0;
			const retention = this.retention.get(dropped.clientId);
			if (retention && dropped.seq > retention.startSeq) {
				retention.droppedThrough = dropped.seq;
			}
		}
		if (stamped.length > 0) {
			this.changed();
		}
		return stamped;
	}

	public snapshotEvents(): WireEvent[] {
		return [...this.events];
	}

	/**
	 * The last seq handed out, for a snapshot's high-water mark: events of
	 * the ring never carry a seq above the mark taken with their snapshot,
	 * so a replayed one that does was written after it, and a replayed one
	 * below it that the snapshot does not hold has left the ring.
	 */
	public get lastSeq(): number {
		return this.seq;
	}

	public beginExec(
		owner?: unknown,
		clientId?: string,
	): {
		execId: number;
		promise: Promise<import("../shared/protocol.ts").ExecResult>;
	} {
		const execId = ++this.execCounter;
		let resolve: (result: import("../shared/protocol.ts").ExecResult) => void;
		const promise = new Promise<import("../shared/protocol.ts").ExecResult>(res => {
			resolve = res;
		});
		const timer = setTimeout(() => {
			this.pendingExecs.delete(execId);
			resolve({ status: "timeout" });
		}, EXEC_TIMEOUT_MS);
		this.pendingExecs.set(execId, {
			settle: result => {
				clearTimeout(timer);
				this.pendingExecs.delete(execId);
				resolve(result);
			},
			timer,
			owner,
			clientId,
		});
		return { execId, promise };
	}

	/** @returns true if a pending execute was resolved. An exec carrying an
	 * owner settles only for that owner (same connection); a report from
	 * any other peer is a forgery attempt and drops. */
	public settleExec(
		report: {
			execId: number;
			clientId: string;
			ok: boolean;
			payload?: unknown;
		},
		fromOwner?: unknown,
	): boolean {
		const pending = this.pendingExecs.get(report.execId);
		if (
			!pending ||
			(pending.owner !== undefined && pending.owner !== fromOwner) ||
			(pending.clientId !== undefined && pending.clientId !== report.clientId)
		) {
			return false;
		}
		pending.settle({
			status: report.ok ? "ok" : "error",
			payload: report.payload,
		});
		return true;
	}
}
