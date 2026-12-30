export const TIMELINE_LIMIT = 500;
export const TIMELINE_BYTES = 8 * 1024 * 1024;

/** Approximate retained size of a wire event, including binary payloads. */
export function eventBytes(event: {
	name: string;
	payload?: unknown;
	initiator?: unknown;
}): number {
	if (typeof event?.name !== "string") {
		return Infinity;
	}
	const seen = new WeakSet<object>();
	let bytes = event.name.length;
	const visit = (value: unknown): void => {
		if (typeof value === "string" || typeof value === "bigint") {
			bytes += String(value).length + 2;
			return;
		}
		if (typeof value !== "object" || value === null) {
			bytes += 8;
			return;
		}
		if (seen.has(value)) {
			bytes += 8;
			return;
		}
		seen.add(value);
		bytes += 8;
		if (ArrayBuffer.isView(value)) {
			visit(value.buffer);
			return;
		}
		if (value instanceof ArrayBuffer) {
			bytes += value.byteLength;
			return;
		}
		if (value instanceof Map || value instanceof Set) {
			const items: Iterable<unknown> =
				value instanceof Map
					? Map.prototype.entries.call(value)
					: Set.prototype.values.call(value);
			for (const item of items) {
				visit(item);
				if (bytes > TIMELINE_BYTES) {
					return;
				}
			}
			return;
		}
		for (const key of Object.keys(value)) {
			bytes += key.length + 2;
			// The inject runs inside the app. Do not execute its getters
			// or toJSON hooks merely to account for a captured event.
			const descriptor = Object.getOwnPropertyDescriptor(value, key);
			if (descriptor && "value" in descriptor) {
				visit(descriptor.value);
			}
			if (bytes > TIMELINE_BYTES) {
				return;
			}
		}
	};
	try {
		visit(event.payload);
		if (event.initiator !== undefined) {
			visit(event.initiator);
		}
		return bytes;
	} catch {
		return Infinity;
	}
}
