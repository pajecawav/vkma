import { redactPayload } from "@vkma.dev/protocol";
import { isObject } from "./sandbox-call.ts";

type Change = { path: string; before: unknown; after: unknown; hiddenChange?: boolean };

// Redact whole responses before descending: a leaf alone loses its parent
// credential or storage-key context. Transport IDs vary even on exact repeats.
function comparable(payload: unknown) {
	if (payload === undefined) {
		return undefined;
	}
	const safe = redactPayload(payload, "local");
	if (isObject(safe)) {
		delete safe["request_id"];
	}
	return safe;
}

// Compare JSON by key (arrays by index), independent of object insertion order.
export function diffResponses(before: unknown, after: unknown, includeEqual = false) {
	const changes: Change[] = [];
	const limit = 200;
	function visit(a: unknown, b: unknown, path: string, rawA: unknown, rawB: unknown) {
		// Compare masked scalars without ever returning either original.
		if (a === b && typeof a === "string" && a.includes("[redacted]") && rawA !== rawB) {
			changes.push({ path, before: a, after: b, hiddenChange: true });
			return;
		}
		if ((!includeEqual && a === b) || changes.length > limit) {
			return;
		}
		if (Array.isArray(a) && Array.isArray(b)) {
			if (!a.length && !b.length && includeEqual) {
				changes.push({ path, before: a, after: b });
			}
			for (let i = 0; i < Math.max(a.length, b.length) && changes.length <= limit; i++) {
				visit(a[i], b[i], `${path}[${i}]`, child(rawA, i), child(rawB, i));
			}
		} else if (isObject(a) && isObject(b)) {
			const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
			if (!keys.size && includeEqual) {
				changes.push({ path, before: a, after: b });
			}
			for (const key of keys) {
				if (changes.length > limit) {
					break;
				}
				const segment = /^[\w$]+$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
				visit(
					Object.hasOwn(a, key) ? a[key] : undefined,
					Object.hasOwn(b, key) ? b[key] : undefined,
					path + segment,
					child(rawA, key),
					child(rawB, key),
				);
			}
		} else {
			changes.push({ path, before: a, after: b });
		}
	}
	visit(comparable(before), comparable(after), "$", before, after);
	return { changes: changes.slice(0, limit), truncated: changes.length > limit };
}

function child(value: unknown, key: string | number): unknown {
	return value && typeof value === "object"
		? Object.getOwnPropertyDescriptor(value, key)?.value
		: undefined;
}
