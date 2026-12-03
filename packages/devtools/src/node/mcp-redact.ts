import { isLaunchParamKey } from "../shared/protocol.ts";

export const RESPONSE_BYTES = 64 * 1024;
const MASK = "[redacted]";
const CUT = "[truncated]";
const URL_PATTERN = /[a-z][a-z0-9+.-]*:\/\/[^\s"'<>]+/gi;
const sensitive = (key: string) =>
	/(?:sign|token|secret|password|passwd|passphrase|authorization|cookie|credential|auth[_-]?key|api[_-]?key|session[_-]?(?:id|key)|bearer|sid|hash)/i.test(
		key,
	);

/** URL query values are opt-in, unlike arbitrary object fields. */
export function safeUrl(value: string, depth = 0): string {
	if (depth > 3) {
		return MASK;
	}
	try {
		const url = new URL(value);
		if (!["https:", "http:"].includes(url.protocol)) {
			return MASK;
		}
		url.username = "";
		url.password = "";
		url.hash = "";
		const params = [...url.searchParams];
		url.search = "";
		for (const [key, val] of params) {
			if (isLaunchParamKey(key)) {
				url.searchParams.append(
					key,
					sensitive(key)
						? MASK
						: val
								.slice(0, 256)
								.replace(URL_PATTERN, nested => safeUrl(nested, depth + 1)),
				);
			}
		}
		return url.toString().slice(0, 2048);
	} catch {
		return MASK;
	}
}

/** Bounded, non-mutating MCP-only copy. Never calls payload toJSON methods. */
export function redact(value: unknown): unknown {
	let remaining = 120;
	const seen = new WeakSet<object>();
	const visit = (item: unknown, depth: number): unknown => {
		if (--remaining < 0 || depth > 7) {
			return CUT;
		}
		if (typeof item === "string") {
			return (
				item
					.slice(0, 4096)
					.replace(URL_PATTERN, url => safeUrl(url))
					.slice(0, 512) + (item.length > 512 ? CUT : "")
			);
		}
		if (item === null || typeof item === "boolean") {
			return item;
		}
		if (typeof item === "number") {
			return Number.isFinite(item) ? item : null;
		}
		if (typeof item !== "object") {
			return "[unserializable]";
		}
		if (seen.has(item)) {
			return "[circular]";
		}
		seen.add(item);
		if (Array.isArray(item)) {
			return item
				.slice(0, 40)
				.map(v => visit(v, depth + 1))
				.concat(item.length > 40 ? [CUT] : []);
		}
		const prototype: unknown = Object.getPrototypeOf(item);
		if (prototype !== null && prototype !== Object.prototype) {
			return "[unserializable]";
		}
		const out: Record<string, unknown> = Object.create(null);
		let count = 0;
		for (const key of Object.keys(item)) {
			if (++count > 40 || remaining < 0) {
				out["$truncated"] = true;
				break;
			}
			const descriptor = Object.getOwnPropertyDescriptor(item, key);
			out[key.slice(0, 128)] = sensitive(key)
				? MASK
				: descriptor && "value" in descriptor
					? visit(descriptor.value, depth + 1)
					: "[accessor]";
		}
		return out;
	};
	return visit(value, 0);
}

export function bytes(value: unknown): number {
	return Buffer.byteLength(JSON.stringify(value));
}

/** Last-resort hard bound, including metadata/execute results. */
export function bounded(value: unknown): unknown {
	try {
		const json = JSON.stringify(value);
		return Buffer.byteLength(json) <= RESPONSE_BYTES
			? (JSON.parse(json) as unknown)
			: { status: "output-truncated", truncated: true };
	} catch {
		return { status: "unserializable-output" };
	}
}
