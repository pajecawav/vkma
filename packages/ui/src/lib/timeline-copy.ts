import { redactPayload, type WireEvent } from "@vkma.dev/protocol";

export interface TimelineGroup {
	/** A send, an unsolicited event or an orphan response. */
	head: WireEvent;
	response?: WireEvent;
}

function payload(event: WireEvent) {
	return event.payload === undefined ? undefined : redactPayload(event.payload, "clipboard");
}

/** Snapshot exactly the displayed groups, in display order, including collapsed data. */
export function timelineJson(groups: readonly TimelineGroup[]): string {
	const entries = groups.map(({ head, response }) => {
		const { seq, ts, clientId, kind, name } = head;
		const row = { seq, ts, clientId, kind };
		if (kind !== "send") {
			return { ...row, name, payload: payload(head), ok: head.ok, reqId: head.reqId };
		}
		const request = { ...row, method: name, params: payload(head) };
		return response
			? {
					...request,
					responseName: response.name,
					response: payload(response),
					ok: response.ok,
					durationMs: Math.max(0, response.ts - ts),
				}
			: request;
	});
	return JSON.stringify(entries, null, 2);
}
