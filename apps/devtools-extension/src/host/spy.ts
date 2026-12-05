import type { WireEvent } from "@vkma.dev/protocol";
import type { TapEvent, VkConnectEnvelope } from "@vkma.dev/protocol/schemas";

const MAX_PENDING_REQUESTS = 500;

/**
 * Spy-mode pairing: the app's outgoing requests are synthesized by the
 * host sniffer while their responses arrive as collector tap events; the
 * only join key is the wire `request_id`.
 *
 * Synthesized sends draw ids from a NEGATIVE counter to avoid colliding
 * with the tap's positive ids. Keep it across client eviction: old
 * timeline rows can outlive the registry entry.
 */
export class SpyTracker {
	private readonly clients = new Map<string, Map<string, number>>();
	private nextSyntheticId = 0;

	private requestsFor(clientId: string): Map<string, number> {
		let requests = this.clients.get(clientId);
		if (requests === undefined) {
			requests = new Map();
			this.clients.set(clientId, requests);
		}
		return requests;
	}

	public reset(clientId: string): void {
		this.clients.delete(clientId);
	}

	public prune(hasClient: (id: string) => boolean): void {
		for (const id of this.clients.keys()) {
			if (!hasClient(id)) {
				this.reset(id);
			}
		}
	}

	/** A sniffed app → host envelope becomes a `send` event. */
	public synthesizeSend(
		clientId: string,
		envelope: VkConnectEnvelope,
		ts = Date.now(),
	): Omit<WireEvent, "seq" | "clientId" | "runId"> {
		const id = --this.nextSyntheticId;
		const requestId = envelope.params["request_id"];
		if (
			requestId !== undefined &&
			(typeof requestId === "string" || typeof requestId === "number")
		) {
			const key = String(requestId);
			const requests = this.requestsFor(clientId);
			requests.delete(key);
			requests.set(key, id);
			if (requests.size > MAX_PENDING_REQUESTS) {
				const oldest = requests.keys().next();
				if (!oldest.done) {
					requests.delete(oldest.value);
				}
			}
		}
		return {
			id,
			ts,
			direction: "out",
			kind: "send",
			name: envelope.handler,
			payload: envelope.params,
		};
	}

	/**
	 * Reclassify a collector tap event: an unsolicited `event` carrying a
	 * sniffed request's wire `request_id` is that request's `response`;
	 * everything else passes through untouched.
	 */
	public reclassify(
		clientId: string,
		event: TapEvent,
	): Omit<WireEvent, "seq" | "clientId" | "runId"> {
		if (event.kind !== "event" || !isPlainObject(event.payload)) {
			return event;
		}
		const wireRequestId = event.payload["request_id"];
		if (typeof wireRequestId !== "string" && typeof wireRequestId !== "number") {
			return event;
		}
		const requests = this.clients.get(clientId);
		const sendId = requests?.get(String(wireRequestId));
		if (requests === undefined || sendId === undefined) {
			return event;
		}
		requests.delete(String(wireRequestId));
		if (requests.size === 0) {
			this.clients.delete(clientId);
		}
		const { request_id: _stripped, ...payload } = event.payload;
		return {
			...event,
			kind: "response",
			reqId: sendId,
			ok: !("error_type" in event.payload),
			payload,
		};
	}
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);
