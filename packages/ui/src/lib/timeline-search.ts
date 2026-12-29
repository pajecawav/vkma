import { redactPayload, type WireEvent } from "@vkma.dev/protocol";
import { apiMethod, isLocal, isObject, okMethod } from "./sandbox-call.ts";

type Entry = Pick<WireEvent, "kind" | "name" | "payload">;

/** Only shorten the collapsed summary. The wire name stays searchable
 * and visible in the expanded row, exports and replay. */
export function apiSummary(event: Entry) {
	if (event.kind !== "send" || (event.name !== apiMethod && event.name !== okMethod)) {
		return;
	}
	const params = event.payload;
	if (!isObject(params)) {
		return;
	}
	const method = params["method"];
	if (
		typeof method !== "string" ||
		method.length > 128 ||
		!/^[a-z]\w*(?:\.\w+)*$/i.test(method)
	) {
		return;
	}
	const service = isLocal({ name: event.name, params }) ? "OK" : "VK";
	return { service, label: `${service} API · ${method}`, method, params: params["params"] };
}

// Immutable tap rows: index only on first search and evict with the row.
// Never run a name regex over a potentially large, untrusted JSON document.
const searchIndex = new WeakMap<Entry, string>();

export function timelineSearch(query: string, matchesName?: (name: string) => boolean) {
	const term = query.trim().toLowerCase();
	return (event: Entry) => {
		if (
			!term ||
			(matchesName ? matchesName(event.name) : event.name.toLowerCase().includes(term))
		) {
			return true;
		}
		const api = apiSummary(event);
		if (api && (api.label.toLowerCase().includes(term) || matchesName?.(api.method))) {
			return true;
		}
		if (event.payload === undefined) {
			return false;
		}
		let text = searchIndex.get(event);
		if (text === undefined) {
			text = JSON.stringify(redactPayload(event.payload, "clipboard")).toLowerCase();
			searchIndex.set(event, text);
		}
		return text.includes(term);
	};
}
