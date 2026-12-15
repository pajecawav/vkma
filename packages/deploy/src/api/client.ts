/**
 * HTTP + VK API client.
 *
 * Wraps `fetch` with:
 * - retry with exponential backoff and jitter (upstream used a fixed 1s)
 * - HTML-body detection (VK occasionally returns error pages)
 * - VK error payload mapping to typed `DeployError`s
 * - AbortSignal support
 * - request/response events with the access token always masked
 */

import { CLI_VERSION, MAX_TIMER_DELAY_MS } from "../constants.ts";
import { DeployError } from "../errors.ts";
import { diagnosticOrigin } from "../redact.ts";
import { httpsBase } from "./destination.ts";
import { runWithRetry } from "./retry.ts";

/** Internal marker: VK error 6 is retriable within the call budget. */
const VK_RATE_LIMIT_RETRY = "E_VK_RATE_LIMIT_RETRY";

/** Internal marker: VK error 22 on the task-creation call is a known
 * upstream flake ("invalid upload_response" despite a valid upload answer,
 * upstream issue #3) and gets more chances within the budget. */
const VK_UPLOAD_RESPONSE_RETRY = "E_VK_UPLOAD_RESPONSE_RETRY";
const UPLOAD_TASK_METHOD = "apps.createGoHostingTask";
const MUTATIONS = new Set([UPLOAD_TASK_METHOD, "apps.confirmDeploy"]);

export type FetchLike = (url: string, init?: RequestInit) => Promise<Response>;

export type ApiParamValue = string | number | boolean | undefined;
export type ApiParams = Record<string, ApiParamValue>;

export interface RequestEvent {
	readonly kind: "request" | "response" | "retry";
	readonly url?: string;
	/** Allowlisted path and parameters for display alongside the origin. */
	readonly target?: string;
	readonly method?: string;
	readonly status?: number;
	/** @deprecated Response payloads are no longer emitted in diagnostics. */
	readonly body?: string;
	readonly attempt?: number;
	readonly maxAttempts?: number;
	readonly error?: string;
}

/** Transport-level options shared by API calls, uploads, and OAuth. */
export interface HttpOptions {
	readonly signal?: AbortSignal;
	readonly onEvent?: (event: RequestEvent) => void;
	readonly fetchImpl?: FetchLike;
	readonly maxAttempts?: number;
	readonly backoffBaseMs?: number;
	/** Injectable sleep for tests; defaults to a real timer. */
	readonly sleep?: (ms: number) => Promise<void>;
}

export interface FetchClientOptions extends HttpOptions {
	readonly accessToken: string;
	readonly apiHost: string;
	readonly apiVersion: string;
}

/** Attach only a reconstructed target, never the wire URL or a server-supplied path. */
export function withRequestTarget(options: HttpOptions, target: string): HttpOptions {
	const { onEvent } = options;
	if (!onEvent) {
		return options;
	}
	return {
		...options,
		onEvent: event => onEvent(event.kind === "request" ? { ...event, target } : event),
	};
}

const DEPLOY_METHODS = new Set([
	"apps.get",
	"apps.getGoHostingUploadServer",
	UPLOAD_TASK_METHOD,
	"apps.subscribeToHostingQueue",
	"apps.confirmDeploy",
]);

function apiDiagnostics(options: FetchClientOptions, method: string, url: string): HttpOptions {
	if (!options.onEvent || !DEPLOY_METHODS.has(method)) {
		return options;
	}
	const { pathname, searchParams } = new URL(url);
	const path = pathname === `/method/${method}` ? pathname : `/***/${method}`;
	const query = new URLSearchParams();
	for (const key of [
		"app_id",
		"version",
		"environment",
		"update_prod",
		"update_dev",
		"v",
		"cli_version",
	]) {
		const value = searchParams.get(key);
		if (value !== null && /^\d+(?:\.\d+)?$/.test(value)) {
			query.set(key, value);
		}
	}
	query.set("access_token", "***");
	return withRequestTarget(options, `${path}?${query}`);
}

const RETRIABLE_STATUS = new Set([429, 500, 502, 503, 504]);

/**
 * True for errors a fresh attempt can plausibly fix: transport failures
 * (`E_TRANSPORT`) and the retriable HTTP statuses. Shared by every
 * transport-calling module so the retry policy cannot drift again.
 */
export function isRetriableTransport(error: unknown): boolean {
	if (!(error instanceof DeployError) || error.kind !== "network") {
		return false;
	}
	if (error.code === "E_TRANSPORT") {
		return true;
	}
	if (typeof error.code === "string" && error.code.startsWith("HTTP_")) {
		return RETRIABLE_STATUS.has(Number(error.code.slice("HTTP_".length)));
	}
	return false;
}

export function joinUrl(host: string, suffix: string): string {
	return host.endsWith("/") ? `${host}${suffix}` : `${host}/${suffix}`;
}

function buildQuery(params: ApiParams): string {
	const parts: string[] = [];
	for (const [key, value] of Object.entries(params)) {
		if (value === undefined) {
			continue;
		}
		parts.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`);
	}
	return parts.join("&");
}

function isAbortError(error: unknown): boolean {
	return error instanceof Error && error.name === "AbortError";
}

function aborted(): DeployError {
	return new DeployError("aborted", "Operation aborted", { code: "E_ABORTED" });
}

/**
 * Composes the user signal with a hard per-request deadline, so a hung
 * server cannot outlive the operation's budget. Deadline checks between
 * requests are advisory on their own (undici's own timeouts default to
 * ~300s). The caller distinguishes a deadline abort from a user abort by
 * checking its own signal.
 */
export function deadlineSignal(signal: AbortSignal | undefined, deadlineAt: number): AbortSignal {
	const remaining = deadlineAt - Date.now();
	if (remaining <= 0) {
		return AbortSignal.abort(new Error("deadline exceeded"));
	}
	const timeoutSignal = AbortSignal.timeout(remaining);
	return signal === undefined ? timeoutSignal : AbortSignal.any([signal, timeoutSignal]);
}

export function assertTimeoutMs(timeoutMs: number): void {
	if (!Number.isInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > MAX_TIMER_DELAY_MS) {
		throw new DeployError(
			"config",
			`Timeout must be an integer from 1 to ${MAX_TIMER_DELAY_MS} milliseconds`,
			{
				code: "E_BAD_TIMEOUT",
			},
		);
	}
}

/**
 * Single transport attempt: one fetch, typed errors, request/response
 * events. Retry policy lives in `runWithRetry`; callers own the budget.
 */
export async function httpOnce(
	url: string,
	options: HttpOptions,
): Promise<{ status: number; text: string }> {
	const fetchImpl = options.fetchImpl ?? fetch;
	const method = "GET";
	const origin = diagnosticOrigin(url);
	// User callbacks run outside the transport try: a buggy onEvent must
	// surface as itself, not be retried and misattributed as a network error.
	options.onEvent?.({ kind: "request", method, url: origin });
	let response: Response;
	let text: string;
	try {
		response = await fetchImpl(url, {
			method,
			headers: { accept: "application/json, text/plain, */*" },
			signal: options.signal,
			// Never follow redirects: the query string carries the access
			// token, and a 3xx (misconfigured apiHost, compromised endpoint)
			// must not forward it to another origin.
			redirect: "error",
		});
		text = await response.text();
	} catch (error) {
		if (isAbortError(error) || options.signal?.aborted) {
			throw aborted();
		}
		if (error instanceof DeployError) {
			throw error;
		}
		// Transport failure (fetch rejects on DNS, socket, TLS...).
		throw new DeployError("network", "Could not complete the HTTP request", {
			code: "E_TRANSPORT",
			details: { origin },
		});
	}
	options.onEvent?.({
		kind: "response",
		status: response.status,
	});
	if (response.ok) {
		return { status: response.status, text };
	}
	throw new DeployError("network", `HTTP ${response.status}`, {
		code: `HTTP_${response.status}`,
		details: { origin },
	});
}

function finalizeTransportError(error: unknown, maxAttempts: number): unknown {
	if (error instanceof DeployError && error.code === "E_TRANSPORT") {
		return new DeployError(
			"network",
			`Request failed after ${maxAttempts} attempts: ${error.message}`,
			{ code: "E_NETWORK", details: error.details },
		);
	}
	return error;
}

/**
 * GET with one retry budget: transport errors and retriable statuses
 * back off with jitter, bounded by `maxAttempts` (default 3) for the
 * whole operation, never per layer.
 */
export async function httpGet(
	url: string,
	options: HttpOptions,
): Promise<{ status: number; text: string }> {
	return runWithRetry(() => httpOnce(url, options), {
		maxAttempts: options.maxAttempts,
		backoffBaseMs: options.backoffBaseMs,
		sleep: options.sleep,
		signal: options.signal,
		shouldRetry: isRetriableTransport,
		onRetry: info => options.onEvent?.({ kind: "retry", ...info }),
		finalizeError: finalizeTransportError,
	});
}

/** Parses a response body, rejecting HTML error pages with a clear message. */
export function parseJsonBody(text: string, url: string): unknown {
	// Strip a UTF-8 BOM first: it defeats both the HTML sniff (trim()
	// does not remove \uFEFF) and JSON.parse, masking real errors.
	const trimmed = text.replace(/^\uFEFF/, "").trim();
	if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html")) {
		throw new DeployError(
			"network",
			"Server returned an HTML page instead of JSON (upstream hit this too)",
			{
				code: "E_HTML_RESPONSE",
				details: { origin: diagnosticOrigin(url) },
			},
		);
	}
	try {
		return JSON.parse(trimmed);
	} catch {
		throw new DeployError("network", `Response is not valid JSON`, {
			code: "E_BAD_JSON",
			details: { origin: diagnosticOrigin(url) },
		});
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Calls a VK API method: `GET {apiHost}{method}?...&v&access_token&cli_version`.
 * One retry budget covers transport errors and VK error code 6 ("too many
 * requests per second") for the whole call.
 */
export async function callApi(
	method: string,
	params: ApiParams,
	options: FetchClientOptions,
): Promise<Record<string, unknown>> {
	const query = buildQuery({
		...params,
		v: options.apiVersion,
		access_token: options.accessToken,
		cli_version: CLI_VERSION,
	});
	const url = `${joinUrl(httpsBase(options.apiHost, "API host").href, method)}?${query}`;
	const mutation = MUTATIONS.has(method);
	const httpOptions = apiDiagnostics(options, method, url);

	return runWithRetry(
		async () => {
			const { text } = await httpOnce(url, httpOptions);
			const json = parseJsonBody(text, url);

			if (isRecord(json) && isRecord(json["error"])) {
				const error = json["error"];
				const value = error["error_code"];
				const code =
					typeof value === "number" || typeof value === "string" ? Number(value) : 0;

				if (code === 6) {
					// Retriable marker, finalized as a VK api error once the
					// budget runs out.
					throw new DeployError("network", "VK error 6 (rate limit)", {
						code: VK_RATE_LIMIT_RETRY,
					});
				}
				if (code === 22 && method === UPLOAD_TASK_METHOD) {
					// Upstream issue #3 flake; other methods see error 22 as
					// a plain (non-retriable) api error.
					throw new DeployError("network", "VK error 22 (invalid upload_response)", {
						code: VK_UPLOAD_RESPONSE_RETRY,
					});
				}
				if (code === 5) {
					throw new DeployError(
						"api",
						`VK authorization failed (error 5). The token is missing, expired, or invalid — run "vkma-deploy login" or set VKMA_ACCESS_TOKEN.`,
						{ code: 5 },
					);
				}
				throw new DeployError(
					"api",
					`VK API error ${Number.isFinite(code) ? code : "unknown"} in ${method}`,
					{
						code,
					},
				);
			}

			if (isRecord(json) && "response" in json) {
				const response = json["response"];
				return isRecord(response) ? response : {};
			}
			throw new DeployError("api", `Unexpected VK API payload from ${method}`, {
				code: "E_BAD_PAYLOAD",
			});
		},
		{
			maxAttempts: options.maxAttempts,
			backoffBaseMs: options.backoffBaseMs,
			sleep: options.sleep,
			signal: options.signal,
			shouldRetry: error =>
				(!mutation && isRetriableTransport(error)) ||
				(error instanceof DeployError &&
					(error.code === VK_RATE_LIMIT_RETRY ||
						error.code === VK_UPLOAD_RESPONSE_RETRY)),
			onRetry: info => options.onEvent?.({ kind: "retry", ...info }),
			finalizeError: (error, maxAttempts) => {
				if (error instanceof DeployError && typeof error.code === "string") {
					if (error.code === VK_RATE_LIMIT_RETRY) {
						return new DeployError("api", "VK API error 6 (rate limit)", {
							code: 6,
						});
					}
					if (error.code === VK_UPLOAD_RESPONSE_RETRY) {
						return new DeployError("api", "VK API error 22 (invalid upload_response)", {
							code: 22,
						});
					}
				}
				if (
					mutation &&
					error instanceof DeployError &&
					(isRetriableTransport(error) ||
						error.code === "E_BAD_JSON" ||
						error.code === "E_HTML_RESPONSE" ||
						error.code === "E_BAD_PAYLOAD")
				) {
					return new DeployError(
						"network",
						`The outcome of ${method} is unknown. Check the deployment in VK before retrying.`,
						{ code: "E_MUTATION_OUTCOME_UNKNOWN" },
					);
				}
				return finalizeTransportError(error, maxAttempts);
			},
		},
	);
}
