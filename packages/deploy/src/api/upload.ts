/**
 * Bundle upload: multipart POST with real byte-level progress.
 *
 * The VK upload endpoint expects a single `file` field with a zip body.
 * We build the multipart envelope manually and stream it through a counting
 * ReadableStream so progress reporting works with native fetch (no deps).
 */

import { randomBytes } from "node:crypto";
import { DeployError } from "../errors.ts";
import { diagnosticOrigin } from "../redact.ts";
import { parseJsonBody, isRetriableTransport, type FetchLike, type HttpOptions } from "./client.ts";
import { httpsDestination } from "./destination.ts";
import { runWithRetry } from "./retry.ts";

export interface UploadOptions extends HttpOptions {
	/** Called at most every `progressIntervalMs` (plus the final call). */
	readonly onProgress?: (sent: number, total: number) => void;
	readonly progressIntervalMs?: number;
}

const CHUNK_SIZE = 64 * 1024;
const DEFAULT_PROGRESS_INTERVAL_MS = 50;

function buildMultipartBody(
	field: string,
	filename: string,
	data: Uint8Array,
	boundary: string,
): readonly Uint8Array[] {
	const encoder = new TextEncoder();
	const head = encoder.encode(
		`--${boundary}\r\nContent-Disposition: form-data; name="${field}"; filename="${filename}"\r\nContent-Type: application/zip\r\n\r\n`,
	);
	const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
	return [head, data, tail];
}

function countingStream(
	parts: readonly Uint8Array[],
	total: number,
	onProgress: UploadOptions["onProgress"],
	intervalMs: number,
	signal: AbortSignal | undefined,
): ReadableStream<Uint8Array> {
	let offset = 0;
	let index = 0;
	let sent = 0;
	let lastReport = 0;
	return new ReadableStream<Uint8Array>({
		pull(controller) {
			// Fetch can keep pulling the body after aborting the request.
			// Stop here instead of reporting discarded bytes as uploaded.
			if (signal?.aborted) {
				controller.error(signal.reason);
				return;
			}
			let part = parts[index];
			while (part !== undefined && offset === part.length) {
				index += 1;
				offset = 0;
				part = parts[index];
			}
			if (part === undefined) {
				controller.close();
				return;
			}
			const chunk = part.subarray(offset, Math.min(offset + CHUNK_SIZE, part.length));
			offset += chunk.length;
			sent += chunk.length;
			const now = Date.now();
			if (now - lastReport >= intervalMs || sent === total) {
				lastReport = now;
				onProgress?.(sent, total);
			}
			controller.enqueue(chunk);
		},
	});
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === "AbortError";
}

/**
 * Uploads `archive` to the presigned `uploadUrl` and returns the parsed JSON
 * response (which later gets base64-encoded into `upload_response`).
 */
export async function uploadBundle(
	uploadUrl: string,
	archive: Uint8Array,
	options: UploadOptions = {},
): Promise<Record<string, unknown>> {
	const fetchImpl: FetchLike = options.fetchImpl ?? fetch;
	httpsDestination(uploadUrl, "Upload URL", "api");
	const origin = diagnosticOrigin(uploadUrl);
	const progressInterval = options.progressIntervalMs ?? DEFAULT_PROGRESS_INTERVAL_MS;

	return runWithRetry(
		async () => {
			const boundary = `----vkmaDeploy${randomBytes(12).toString("hex")}`;
			// "build.zip" matches upstream's zip-a-folder output name exactly
			// (their default bundleFile), one less wire difference.
			const parts = buildMultipartBody("file", "build.zip", archive, boundary);
			const length = parts.reduce((total, part) => total + part.length, 0);
			// User callbacks run outside the transport try (see httpOnce).
			options.onEvent?.({ kind: "request", method: "POST", url: origin });
			let progressFailed = false;
			let progressError: unknown;
			const onProgress =
				options.onProgress === undefined
					? undefined
					: (sent: number, total: number) => {
							try {
								options.onProgress?.(sent, total);
							} catch (error) {
								progressFailed = true;
								progressError = error;
								throw error;
							}
						};

			let response: Response;
			let text: string;
			try {
				response = await fetchImpl(uploadUrl, {
					method: "POST",
					headers: {
						"content-type": `multipart/form-data; boundary=${boundary}`,
						"content-length": String(length),
					},
					body: countingStream(
						parts,
						length,
						onProgress,
						progressInterval,
						options.signal,
					),
					signal: options.signal,
					// Required by undici when the body is a stream.
					duplex: "half",
					// The upload URL comes from the VK API over HTTPS; a 3xx
					// must not walk the bundle (and any query secrets) elsewhere.
					redirect: "error",
				} as RequestInit);
				text = await response.text();
			} catch (error) {
				if (progressFailed) {
					throw progressError;
				}
				if (isAbortError(error) || options.signal?.aborted) {
					throw new DeployError("aborted", "Upload aborted", { code: "E_ABORTED" });
				}
				if (error instanceof DeployError) {
					throw error;
				}
				throw new DeployError("network", "Could not complete the upload request", {
					code: "E_TRANSPORT",
					details: { origin },
				});
			}
			options.onEvent?.({
				kind: "response",
				status: response.status,
			});

			if (response.ok) {
				const payload = parseJsonBody(text, uploadUrl);
				if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
					throw new DeployError("api", "Upload response must be a JSON object", {
						code: "E_BAD_UPLOAD_RESPONSE",
					});
				}
				return payload as Record<string, unknown>;
			}
			throw new DeployError("network", `Upload failed: HTTP ${response.status}`, {
				code: `HTTP_${response.status}`,
			});
		},
		{
			maxAttempts: options.maxAttempts,
			backoffBaseMs: options.backoffBaseMs,
			sleep: options.sleep,
			signal: options.signal,
			shouldRetry: isRetriableTransport,
			onRetry: info => options.onEvent?.({ kind: "retry", ...info }),
			finalizeError: (error, maxAttempts) =>
				error instanceof DeployError && error.code === "E_TRANSPORT"
					? new DeployError(
							"network",
							`Upload failed after ${maxAttempts} attempts: ${error.message}`,
							{ code: "E_NETWORK", details: { origin } },
						)
					: error,
		},
	);
}
