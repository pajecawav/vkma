/**
 * The single retry policy for every transport call.
 *
 * One operation = one attempt budget: `runWithRetry` owns the loop, the
 * exponential backoff with jitter, and the abort checks. Callers decide
 * *what* is retriable via `shouldRetry`. Layered retry loops (one inside
 * the transport, one around the API call) multiplied request counts and
 * are gone for good.
 */

import { DeployError } from "../errors.ts";

/** Upper bound of the random jitter added to every backoff delay. */
export const RETRY_JITTER_MS = 250;

const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_BACKOFF_BASE_MS = 500;

export function abortError(): DeployError {
	return new DeployError("aborted", "Operation aborted", { code: "E_ABORTED" });
}

export function throwIfAborted(signal?: AbortSignal): void {
	if (signal?.aborted) {
		throw abortError();
	}
}

export async function awaitWithAbort<T>(work: Promise<T>, signal?: AbortSignal): Promise<T> {
	if (signal === undefined) {
		return work;
	}
	let onAbort: () => void = () => {};
	const interrupted = new Promise<never>((_, reject) => {
		onAbort = () => reject(abortError());
		signal.addEventListener("abort", onAbort, { once: true });
		if (signal.aborted) {
			onAbort();
		}
	});
	try {
		return await Promise.race([work, interrupted]);
	} finally {
		signal.removeEventListener("abort", onAbort);
	}
}

export async function sleepWithAbort(
	ms: number,
	signal?: AbortSignal,
	sleep?: (ms: number) => Promise<void>,
): Promise<void> {
	throwIfAborted(signal);
	if (sleep !== undefined) {
		return awaitWithAbort(sleep(ms), signal);
	}
	let timer: ReturnType<typeof setTimeout> | undefined;
	try {
		await awaitWithAbort(
			new Promise<void>(resolve => {
				timer = setTimeout(resolve, ms);
			}),
			signal,
		);
	} finally {
		clearTimeout(timer);
	}
}

export interface RetryOptions {
	/** Total attempt budget for the whole operation. Default: 3. */
	readonly maxAttempts?: number;
	/** Backoff base in ms; delay = base * 2^(attempt-1) + jitter(0..250). */
	readonly backoffBaseMs?: number;
	/** Injectable sleep for tests; defaults to a real timer. */
	readonly sleep?: (ms: number) => Promise<void>;
	readonly signal?: AbortSignal;
	/** Emitted before each backoff with attempt counters and the error. */
	readonly onRetry?: (info: { attempt: number; maxAttempts: number; error: string }) => void;
	/** Decides whether a thrown error is worth another attempt. */
	readonly shouldRetry?: (error: unknown) => boolean;
	/** Rewrites the last error after the budget is exhausted. */
	readonly finalizeError?: (error: unknown, maxAttempts: number) => unknown;
}

/** Exponential backoff with jitter: `base * 2^(attempt-1) + jitter(0..250)`. */
export function retryDelayMs(attempt: number, baseMs: number): number {
	return baseMs * 2 ** (attempt - 1) + Math.floor(Math.random() * RETRY_JITTER_MS);
}

export async function runWithRetry<T>(
	fn: () => Promise<T>,
	options: RetryOptions = {},
): Promise<T> {
	const maxAttempts = options.maxAttempts ?? DEFAULT_MAX_ATTEMPTS;
	const baseMs = options.backoffBaseMs ?? DEFAULT_BACKOFF_BASE_MS;

	for (let attempt = 1; ; attempt++) {
		throwIfAborted(options.signal);
		try {
			return await fn();
		} catch (error) {
			// Aborts are never retried and never rewritten.
			if (
				error instanceof DeployError &&
				error.kind === "aborted" &&
				!options.signal?.aborted
			) {
				throw error;
			}
			if (options.signal?.aborted) {
				throw abortError();
			}
			const retriable = options.shouldRetry?.(error) ?? false;
			if (!retriable || attempt >= maxAttempts) {
				throw options.finalizeError ? options.finalizeError(error, maxAttempts) : error;
			}
			options.onRetry?.({
				attempt,
				maxAttempts,
				error: error instanceof Error ? error.message : String(error),
			});
			await sleepWithAbort(retryDelayMs(attempt, baseMs), options.signal, options.sleep);
		}
	}
}
