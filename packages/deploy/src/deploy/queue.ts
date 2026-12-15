/**
 * Hosting queue: subscribe + long-poll until both environments are handled.
 *
 * Event codes (upstream semantics):
 *  200 success · 201 URLs changed · 202 environment skipped · 203 push sent
 *  204 push approved · 205 confirm via message code · 206 test group URL
 *
 * Fixes vs upstream: a hard deadline (issue #119, upstream polls forever),
 * AbortSignal support, structured events for library consumers, and errors
 * that say which event code failed.
 */

import {
	assertTimeoutMs,
	callApi,
	deadlineSignal,
	httpGet,
	parseJsonBody,
	withRequestTarget,
	type FetchClientOptions,
	type RequestEvent,
} from "../api/client.ts";
import { httpsDestination, isHostingUrl } from "../api/destination.ts";
import { awaitWithAbort, throwIfAborted } from "../api/retry.ts";
import {
	ERROR_TEST_GROUP_UPDATE,
	EVENT_CODE,
	ENV_DEV,
	ENV_PRODUCTION,
	QUEUE_POLL_WAIT_SEC,
	URL_KEYS,
} from "../constants.ts";
import { DeployError } from "../errors.ts";

export interface QueueUrlUpdate {
	readonly isProduction: boolean;
	readonly urls: Record<string, string>;
}

export interface QueueEvent {
	readonly code: number;
	readonly message?: string;
	readonly urlUpdate?: QueueUrlUpdate;
	readonly testGroupUrl?: string;
}

export interface WaitForQueueOptions extends FetchClientOptions {
	readonly appId: number;
	readonly version: number;
	/** Overall deadline in ms (from `queueTimeoutSec` / `--timeout`). */
	readonly timeoutMs: number;
	/**
	 * Environments this deploy targets. Non-targeted environments count as
	 * handled immediately, so single-environment deploys terminate on their
	 * own URL event instead of waiting for a server skip event (202).
	 * Default: both.
	 */
	readonly environments?: { dev: boolean; production: boolean };
	/**
	 * Provides the confirmation code for event 205.
	 * Without it, event 205 fails with a `user` error explaining the options.
	 */
	readonly confirmCode?: () => Promise<string>;
	readonly onQueueEvent?: (event: QueueEvent) => void;
}

export interface QueueResult {
	readonly urls: { production?: Record<string, string>; dev?: Record<string, string> };
	readonly testGroupUrl?: string;
	readonly pushSent: boolean;
	readonly confirmed: boolean;
}

export class HostingQueueTimeoutError extends DeployError {
	public constructor(
		public readonly deployment: {
			appId: number;
			version: number;
			environment: "dev" | "production" | "both";
		},
		public readonly timeoutMs: number,
	) {
		super(
			"network",
			`Timed out after ${timeoutMs / 1000}s waiting for app ${deployment.appId}, version ${deployment.version}. Its deployment outcome is unknown.`,
			{ code: "E_QUEUE_TIMEOUT", details: { ...deployment, timeoutMs, outcome: "unknown" } },
		);
	}
}

export function queueEnvironments(environment: "dev" | "production" | "both"): {
	dev: boolean;
	production: boolean;
} {
	return { dev: environment !== "production", production: environment !== "dev" };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function waitForQueue(options: WaitForQueueOptions): Promise<QueueResult> {
	assertTimeoutMs(options.timeoutMs);
	let deadline = Date.now() + options.timeoutMs;
	const targets = options.environments ?? { dev: true, production: true };
	const environment =
		targets.dev === targets.production ? "both" : targets.dev ? "dev" : "production";
	const queueTimeoutError = () =>
		new HostingQueueTimeoutError(
			{ appId: options.appId, version: options.version, environment },
			options.timeoutMs,
		);
	async function withinDeadline<T>(request: (signal: AbortSignal) => Promise<T>): Promise<T> {
		throwIfAborted(options.signal);
		const signal = deadlineSignal(options.signal, deadline);
		try {
			const result = await awaitWithAbort(request(signal), signal);
			throwIfAborted(signal);
			if (Date.now() >= deadline) {
				throw queueTimeoutError();
			}
			return result;
		} catch (error) {
			if (signal.aborted && !options.signal?.aborted) {
				throw queueTimeoutError();
			}
			throw error;
		}
	}

	const subscribe = await withinDeadline(signal =>
		callApi(
			"apps.subscribeToHostingQueue",
			{ app_id: options.appId, version: options.version },
			{ ...options, signal },
		),
	);
	const baseUrl = subscribe["base_url"];
	const key = subscribe["key"];
	const ts = subscribe["ts"];
	const pollId = subscribe["app_id"];
	if (
		typeof baseUrl !== "string" ||
		typeof key !== "string" ||
		(typeof ts !== "string" && typeof ts !== "number") ||
		typeof pollId !== "number"
	) {
		throw new DeployError("api", "Malformed subscribeToHostingQueue response", {
			code: "E_BAD_SUBSCRIBE",
		});
	}

	const pollDestination = httpsDestination(baseUrl, "Hosting queue URL", "api");
	const handled = { production: !targets.production, dev: !targets.dev };
	const result: {
		urls: { production?: Record<string, string>; dev?: Record<string, string> };
		testGroupUrl?: string;
		pushSent: boolean;
		confirmed: boolean;
	} = { urls: {}, pushSent: false, confirmed: false };
	let currentTs = String(ts);

	for (;;) {
		pollDestination.searchParams.set("act", "a_check");
		pollDestination.searchParams.set("key", key);
		pollDestination.searchParams.set("ts", currentTs);
		pollDestination.searchParams.set("id", String(pollId));
		pollDestination.searchParams.set("wait", String(QUEUE_POLL_WAIT_SEC));
		const pollUrl = pollDestination.href;
		// The subscription may include a signed path, extra query fields and an opaque cursor.
		const path = pollDestination.pathname === "/" ? "/" : "/***";
		const tsLabel = /^\d{1,20}$/.test(currentTs) ? currentTs : "***";
		const target = `${path}?act=a_check&key=***&ts=${tsLabel}&id=${pollId}&wait=${QUEUE_POLL_WAIT_SEC}`;
		const response = await withinDeadline(signal =>
			httpGet(pollUrl, withRequestTarget({ ...options, signal }, target)),
		);
		const json = parseJsonBody(response.text, pollUrl);
		if (
			!isRecord(json) ||
			(typeof json["ts"] !== "string" && typeof json["ts"] !== "number") ||
			(json["events"] !== undefined && !Array.isArray(json["events"]))
		) {
			throw new DeployError("api", "Malformed hosting queue response", {
				code: "E_BAD_QUEUE",
			});
		}
		currentTs = String(json["ts"]);

		for (const wrapper of json["events"] ?? []) {
			const data = isRecord(wrapper) ? wrapper["data"] : undefined;
			if (!isRecord(data)) {
				continue;
			}
			const type = data["type"];
			const rawCode = data["code"];
			const code =
				typeof rawCode === "number" || typeof rawCode === "string" ? Number(rawCode) : 0;
			const rawMessage = data["message"];
			const message = isRecord(rawMessage) ? rawMessage : undefined;

			if (type === "error") {
				if (code === ERROR_TEST_GROUP_UPDATE) {
					options.onEvent?.({
						kind: "retry",
						error: "Test group URL update error (code 109)",
					} satisfies RequestEvent);
					continue;
				}
				throw new DeployError("api", `Deploy failed, error code #${code}`, { code });
			}

			if (type !== "success") {
				continue;
			}

			switch (code) {
				case EVENT_CODE.success:
					options.onQueueEvent?.({ code });
					break;

				case EVENT_CODE.urlsChanged: {
					const urls = isRecord(message?.["urls"]) ? message["urls"] : undefined;
					if (urls === undefined || Object.keys(urls).length === 0) {
						break;
					}
					const isProduction = message?.["is_production"] === true;
					// Legacy iframe_url is omitted, same as upstream.
					const clean = Object.fromEntries(
						Object.entries(urls).filter(
							([urlKey, urlValue]) =>
								urlKey !== URL_KEYS.webLegacy && isHostingUrl(urlValue),
						),
					) as Record<string, string>;
					if (Object.keys(clean).length === 0) {
						break;
					}
					if (isProduction) {
						handled.production = true;
						result.urls.production = clean;
					} else {
						handled.dev = true;
						result.urls.dev = clean;
					}
					options.onQueueEvent?.({ code, urlUpdate: { isProduction, urls: clean } });
					break;
				}

				case EVENT_CODE.skipEnvironment: {
					const rawEnvironment = message?.["environment"];
					const environmentText =
						typeof rawEnvironment === "string" || typeof rawEnvironment === "number"
							? String(rawEnvironment)
							: "";
					const environment = Number.parseInt(environmentText, 10);
					if (environment === ENV_DEV) {
						handled.dev = true;
					} else if (environment === ENV_PRODUCTION) {
						handled.production = true;
					}
					options.onQueueEvent?.({ code });
					break;
				}

				case EVENT_CODE.pushSent:
					result.pushSent = true;
					options.onQueueEvent?.({ code });
					break;

				case EVENT_CODE.pushApproved:
					result.confirmed = true;
					options.onQueueEvent?.({ code });
					break;

				case EVENT_CODE.confirmViaMessage: {
					if (options.confirmCode === undefined) {
						throw new DeployError(
							"user",
							"Deploy requires a confirmation code (VK sent it via message, event 205). Run from an interactive terminal to enter it, or provide a confirmCode() callback (library).",
							{ code: 205 },
						);
					}
					const promptStartedAt = Date.now();
					const code2 = await awaitWithAbort(options.confirmCode(), options.signal);
					// The deadline budgets network waiting, not the human
					// entering the code VK just sent them.
					deadline += Date.now() - promptStartedAt;
					await withinDeadline(signal =>
						callApi(
							"apps.confirmDeploy",
							{ app_id: options.appId, version: options.version, code: code2 },
							{ ...options, signal },
						),
					);
					options.onQueueEvent?.({ code });
					break;
				}

				case EVENT_CODE.testGroupUrlUpdated: {
					const url = message?.["url"];
					const testGroupUrl = isHostingUrl(url) ? url : undefined;
					if (testGroupUrl !== undefined) {
						result.testGroupUrl = testGroupUrl;
					}
					options.onQueueEvent?.({
						code,
						testGroupUrl,
					});
					break;
				}

				default:
					options.onQueueEvent?.({ code });
					break;
			}
		}

		if (handled.production && handled.dev) {
			return result;
		}
	}
}
