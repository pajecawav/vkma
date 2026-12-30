import { isLaunchParamKey } from "./launch-params.ts";

const MASK = "[redacted]";
const CUT = "[truncated]";
// Bound scheme matching: clipboard payloads can contain long base64 strings.
const URL_PATTERN = /[a-z][a-z0-9+.-]{0,31}:\/\/[^\s"'<>]+/gi;
const sensitive = (key: string) =>
	/(?:sign|token|secret|password|passwd|passphrase|authorization|cookie|credential|auth[_-]?key|api[_-]?key|session[_-]?(?:id|key)|bearer|sid|hash)/i.test(
		key,
	);

// Local inspection and the Sandbox editor understand these public Bridge
// fields. Do not broaden what goes to MCP or into bulk log exports.
const publicFields = new Set(["signed", "hashtag", "vk_access_token_settings"]);
export function sensitiveField(key: string) {
	return !publicFields.has(key) && sensitive(key);
}

// On WebViews the clipboard fallback is itself a bridge send. Its text
// no longer carries the field name that identified it as a credential.
export function isServiceCopy(payload: object) {
	const id: unknown = Object.getOwnPropertyDescriptor(payload, "request_id")?.value;
	return (
		typeof id === "string" &&
		id.startsWith("sandbox_service_") &&
		Object.hasOwn(payload, "text")
	);
}

export function localText(value: string, mask = MASK) {
	return value
		.replace(/(\/\/)[^/\s?#]*@/g, `$1${mask}@`)
		.replace(/([?&#])([^?&#=\s]+)=([^?&#\s]*)/g, (pair, prefix: string, key: string) => {
			try {
				return sensitiveField(decodeURIComponent(key)) ? `${prefix}${key}=${mask}` : pair;
			} catch {
				return `${prefix}${key}=${mask}`;
			}
		});
}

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

/** Share credential masking between MCP previews and full timeline copies.
 * Never mutate the live event or invoke its payload's toJSON. */
export function redactPayload(
	value: unknown,
	mode: "preview" | "clipboard" | "local" | "share",
): unknown {
	const preview = mode === "preview";
	const maskField = mode === "local" || mode === "share" ? sensitiveField : sensitive;
	const maxItems = preview ? 40 : Infinity;
	let remaining = preview ? 120 : Infinity;
	const seen = new WeakSet<object>();
	const visit = (item: unknown, depth: number): unknown => {
		if (--remaining < 0 || depth > (preview ? 7 : 32)) {
			return CUT;
		}
		if (typeof item === "string") {
			if (mode === "local") {
				return localText(item);
			}
			if (mode === "share") {
				// Reject unverified parameters even on relative links. Plain
				// public links need no URL serialization or normalization.
				if (localText(item) !== item || /[?&#][^?&#=\s]+=/.test(item)) {
					return MASK;
				}
				return item.replace(URL_PATTERN, url =>
					/^https?:\/\//i.test(url) && !/[?#]/.test(url) ? url : MASK,
				);
			}
			if (!preview) {
				return item
					.replace(URL_PATTERN, url => safeUrl(url))
					.replace(
						/([?&#])([^?&#=\s]+)=([^&#\s]*)/g,
						(pair, prefix: string, key: string) =>
							sensitive(key) ? `${prefix}${key}=${MASK}` : pair,
					);
			}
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
				.slice(0, maxItems)
				.map(v => visit(v, depth + 1))
				.concat(item.length > maxItems ? [CUT] : []);
		}
		const prototype: unknown = Object.getPrototypeOf(item);
		if (prototype !== null && prototype !== Object.prototype) {
			return "[unserializable]";
		}
		const out: Record<string, unknown> = Object.create(null);
		// StorageGet/Set carry credentials as { key: "access_token", value: ... }.
		const storageKey: unknown = Object.getOwnPropertyDescriptor(item, "key")?.value;
		const maskValue = typeof storageKey === "string" && sensitive(storageKey);
		const serviceCopy = isServiceCopy(item);
		let count = 0;
		for (const key of Object.keys(item)) {
			if (++count > maxItems || remaining < 0) {
				out["$truncated"] = true;
				break;
			}
			const descriptor = Object.getOwnPropertyDescriptor(item, key);
			out[preview ? key.slice(0, 128) : key] =
				maskField(key) || (maskValue && key === "value") || (serviceCopy && key === "text")
					? MASK
					: descriptor && "value" in descriptor
						? visit(descriptor.value, depth + 1)
						: "[accessor]";
		}
		return out;
	};
	return visit(value, 0);
}
