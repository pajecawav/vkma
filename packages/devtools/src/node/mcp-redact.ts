import { redactPayload } from "@vkma.dev/protocol";

export { safeUrl } from "@vkma.dev/protocol";

export const RESPONSE_BYTES = 64 * 1024;

export function redact(value: unknown): unknown {
	return redactPayload(value, "preview");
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
