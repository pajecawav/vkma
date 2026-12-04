/**
 * Deploy orchestration: config -> token -> preflight -> zip -> upload ->
 * create task -> wait for the hosting queue.
 *
 * This is the library core. It never touches `process`, never reads CLI
 * flags, and never calls `process.exit`. The CLI layer does all that.
 */

import fs from "node:fs/promises";
import {
	callApi,
	deadlineSignal,
	type FetchLike,
	type HttpOptions,
	type RequestEvent,
} from "../api/client.ts";
import { assertTrustedHost } from "../api/destination.ts";
import { awaitWithAbort, throwIfAborted } from "../api/retry.ts";
import { uploadBundle } from "../api/upload.ts";
import { resolveConfig, assertDeployReadiness } from "../config/resolve.ts";
import {
	CONFIG_DEFAULTS,
	type DeployConfigInput,
	type ResolveResult,
	type ResolvedConfig,
	type ResolvedConfigMeta,
} from "../config/schema.ts";
import { ENV_BOTH, ENV_DEV, ENV_PRODUCTION } from "../constants.ts";
import { loadCredentials } from "../credentials/store.ts";
import { DeployError } from "../errors.ts";
import { endpointArchivePath, preflight } from "../preflight.ts";
import { redactConfig } from "../redact.ts";
import { archiveFiles, zipDirectory } from "../zip.ts";
import { queueEnvironments, waitForQueue, type QueueEvent } from "./queue.ts";

export type DeployInput = DeployConfigInput | string | undefined;

/** Transport knobs inherited by every network call `deploy()` makes. */
export interface DeployOptions {
	readonly cwd?: string;
	readonly configPath?: string;
	readonly env?: Record<string, string | undefined>;
	/** CLI-flag overrides (highest precedence). */
	readonly overrides?: DeployConfigInput;
	readonly confirmCode?: () => Promise<string>;
	readonly dryRun?: boolean;
	/** Explicitly trust a non-default HTTPS API origin to receive the deploy token. */
	readonly allowCustomHosts?: boolean;
	readonly onEvent?: (event: DeployEvent) => void;
	readonly onQueueEvent?: (event: QueueEvent) => void;
	readonly signal?: AbortSignal;
	readonly fetchImpl?: FetchLike;
	readonly maxAttempts?: number;
	readonly backoffBaseMs?: number;
	readonly sleep?: (ms: number) => Promise<void>;
}

export interface DeployResult {
	readonly dryRun: boolean;
	readonly appId: number;
	readonly environment: ResolvedConfig["environment"];
	readonly version?: number;
	readonly urls: { production?: Record<string, string>; dev?: Record<string, string> };
	readonly testGroupUrl?: string;
	readonly bundleBytes?: number;
	readonly bundleFiles?: number;
	readonly durationMs: number;
}

export type DeployEvent =
	| { type: "config:resolved"; config: ResolvedConfig; meta: ResolvedConfigMeta }
	| { type: "token:resolved"; source: TokenSource }
	| {
			type: "preflight:done";
			staticPath?: string;
			bundlePath?: string;
			endpointFiles: { platform: string; file: string }[];
	  }
	| { type: "zip:done"; bytes: number; archiveBytes: number; files: number }
	| { type: "upload:start"; total: number }
	| { type: "upload:progress"; sent: number; total: number }
	| { type: "upload:done" }
	| { type: "task:created"; version: number }
	| { type: "deploy:success"; result: DeployResult }
	| { type: "http"; event: RequestEvent };

function environmentBitmask(environment: ResolvedConfig["environment"]): number {
	switch (environment) {
		case "dev":
			return ENV_DEV;
		case "production":
			return ENV_PRODUCTION;
		default:
			return ENV_BOTH;
	}
}

function buildTaskParams(
	config: ResolvedConfig,
	sources: ResolvedConfigMeta["sources"],
): Record<string, string | number> {
	const params: Record<string, string | number> = {
		app_id: config.appId,
		environment: environmentBitmask(config.environment),
	};
	if (config.testGroupName !== undefined) {
		params["test_group_name"] = config.testGroupName;
	}
	// Upstream parity ('update_prod' in cfg): the flags are sent only when
	// explicitly set, via config file, env var, or CLI flag. Absent flags
	// fall back to VK server defaults instead of pinning 1/1.
	if (sources["updateProd"] !== undefined) {
		params["update_prod"] = config.updateProd ? 1 : 0;
	}
	if (sources["updateDev"] !== undefined) {
		params["update_dev"] = config.updateDev ? 1 : 0;
	}
	// Upstream parity: endpoint_* params exist only for configured platforms.
	for (const [platform, endpoint] of Object.entries(config.endpoints)) {
		params[`endpoint_${platform}`] = endpoint;
	}
	return params;
}

/**
 * The selected credential, if any. The CLI uses the same lookup when
 * explaining a deployment without contacting VK.
 */
type TokenSource = "config" | "env" | "vkma" | "upstream-configstore";

export async function findDeployToken(
	config: ResolvedConfig,
	meta: ResolvedConfigMeta,
	env: Record<string, string | undefined>,
): Promise<{ accessToken: string; source: TokenSource } | undefined> {
	if (config.accessToken !== undefined && config.accessToken !== "") {
		return {
			accessToken: config.accessToken,
			source: meta.sources["accessToken"] === "env" ? "env" : "config",
		};
	}
	return loadCredentials(env);
}

/**
 * The access token this deploy uses, by the documented precedence
 * (config/env token first, then the credential stores). Throws
 * `E_NO_TOKEN` when no layer provides one.
 */
export async function resolveToken(
	config: ResolvedConfig,
	meta: ResolvedConfigMeta,
	env: Record<string, string | undefined>,
	onEvent?: (event: DeployEvent) => void,
): Promise<string> {
	const selected = await findDeployToken(config, meta, env);
	if (selected !== undefined) {
		onEvent?.({ type: "token:resolved", source: selected.source });
		return selected.accessToken;
	}
	throw new DeployError(
		"user",
		'No access token. Run "vkma-deploy login", set VKMA_ACCESS_TOKEN (legacy: MINI_APPS_ACCESS_TOKEN), or put accessToken in the config.',
		{ code: "E_NO_TOKEN" },
	);
}

const PHASE_LABELS = {
	"upload-server": "requesting an upload server from VK",
	upload: "uploading the bundle",
	"create-task": "creating the hosting task in VK",
} as const;

async function runDeployPhase<T>(
	phase: keyof typeof PHASE_LABELS,
	timeoutSec: number,
	config: ResolvedConfig,
	userSignal: AbortSignal | undefined,
	run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
	throwIfAborted(userSignal);
	const deadline = Date.now() + timeoutSec * 1000;
	const signal = deadlineSignal(userSignal, deadline);
	try {
		const result = await awaitWithAbort(run(signal), signal);
		throwIfAborted(signal);
		return result;
	} catch (error) {
		throwIfAborted(userSignal);
		if (!signal.aborted) {
			throw error;
		}
		const outcomeUnknown = phase === "create-task";
		throw new DeployError(
			"network",
			`Timed out after ${timeoutSec}s while ${PHASE_LABELS[phase]}.${outcomeUnknown ? " VK may already have created a task. Check the deployment in VK before retrying." : ""}`,
			{
				code: outcomeUnknown ? "E_MUTATION_OUTCOME_UNKNOWN" : "E_DEPLOY_PHASE_TIMEOUT",
				details: {
					phase,
					appId: config.appId,
					environment: config.environment,
					timeoutMs: timeoutSec * 1000,
					outcome: outcomeUnknown ? "unknown" : "task-not-submitted",
				},
			},
		);
	}
}

/**
 * Runs a deploy. Accepts:
 * - `undefined`. Discover the config from `options.cwd` (default: cwd)
 * - a directory path. Discover from there
 * - a config object. Use it directly (env vars still apply on top, exactly
 *   like a discovered config file)
 */
export async function deploy(
	input?: DeployInput,
	options: DeployOptions = {},
): Promise<DeployResult> {
	throwIfAborted(options.signal);
	const cwd = typeof input === "string" ? input : (options.cwd ?? process.cwd());
	const resolved = await resolveConfig({
		cwd,
		configPath: options.configPath,
		env: options.env,
		config: typeof input === "object" && input !== null ? input : undefined,
		overrides: options.overrides,
	});
	return deployResolved(resolved, options, cwd);
}

/**
 * Runs a deploy from an already-resolved configuration. The CLI resolves
 * once for logging and passes the result here. A second discovery pass
 * (and a second TS temp-file round-trip) per deploy is pure waste.
 */
export async function deployResolved(
	resolved: ResolveResult,
	options: DeployOptions = {},
	cwd: string = process.cwd(),
): Promise<DeployResult> {
	throwIfAborted(options.signal);
	const startedAt = Date.now();
	const { config, meta } = resolved;
	options.onEvent?.({ type: "config:resolved", config: redactConfig(config), meta });

	// Deploy-only completeness: login and `config` resolve without it, so
	// it is enforced here at the mouth of the deploy flow (the wire
	// invariant, VK ignores tasks without endpoint_* params, lives on).
	assertDeployReadiness(config, {
		legacy: meta.legacy,
		cwd,
		hasConfigFile: meta.configPath !== undefined || meta.inline === true,
		configPath: meta.configPath,
	});

	const env = options.env ?? process.env;
	const dryRun = options.dryRun === true;
	if (!dryRun) {
		assertTrustedHost(
			config.apiHost,
			CONFIG_DEFAULTS.apiHost,
			"API host",
			options.allowCustomHosts,
		);
	}
	throwIfAborted(options.signal);
	const preflightResult = await preflight(config, cwd);
	throwIfAborted(options.signal);
	options.onEvent?.({
		type: "preflight:done",
		staticPath: preflightResult.staticPath,
		bundlePath: preflightResult.bundlePath,
		endpointFiles: preflightResult.endpointFiles.map(({ platform, file }) => ({
			platform,
			file,
		})),
	});

	const accessToken = dryRun ? undefined : await resolveToken(config, meta, env, options.onEvent);
	throwIfAborted(options.signal);
	let archive: Uint8Array;
	let sourceBytes: number;
	if (preflightResult.bundlePath !== undefined) {
		try {
			archive = await fs.readFile(preflightResult.bundlePath, { signal: options.signal });
		} catch (cause) {
			throwIfAborted(options.signal);
			throw new DeployError("config", `Cannot read bundle: ${preflightResult.bundlePath}`, {
				cause,
			});
		}
		sourceBytes = archive.length;
	} else {
		const zipped = await zipDirectory(preflightResult.staticPath as string, {
			signal: options.signal,
		});
		archive = zipped.archive;
		sourceBytes = zipped.bytes;
	}
	throwIfAborted(options.signal);
	const files = archiveFiles(archive);
	for (const [platform, endpoint] of Object.entries(config.endpoints)) {
		if (!files.has(endpointArchivePath(endpoint))) {
			throw new DeployError(
				"config",
				`Endpoint file for "${platform}" is not in the ZIP: ${endpoint}`,
				{
					code: "E_NO_ENDPOINT",
				},
			);
		}
	}
	options.onEvent?.({
		type: "zip:done",
		bytes: sourceBytes,
		archiveBytes: archive.length,
		files: files.size,
	});
	throwIfAborted(options.signal);

	if (accessToken === undefined) {
		return {
			dryRun: true,
			appId: config.appId,
			environment: config.environment,
			urls: {},
			bundleBytes: archive.length,
			bundleFiles: files.size,
			durationMs: Date.now() - startedAt,
		};
	}

	const httpOptions: HttpOptions & { fetchImpl?: FetchLike } = {
		signal: options.signal,
		onEvent:
			options.onEvent === undefined
				? undefined
				: event => options.onEvent?.({ type: "http", event }),
		fetchImpl: options.fetchImpl,
		maxAttempts: options.maxAttempts,
		backoffBaseMs: options.backoffBaseMs,
		sleep: options.sleep,
	};

	const taskParams = buildTaskParams(config, meta.sources);
	const requestTimeoutSec = config.requestTimeoutSec ?? CONFIG_DEFAULTS.requestTimeoutSec;
	const apiOptions = {
		...httpOptions,
		accessToken,
		apiHost: config.apiHost,
		apiVersion: config.apiVersion,
	};
	const uploadServer = await runDeployPhase(
		"upload-server",
		requestTimeoutSec,
		config,
		options.signal,
		signal => callApi("apps.getGoHostingUploadServer", taskParams, { ...apiOptions, signal }),
	);
	const uploadUrl = uploadServer["upload_url"];
	if (typeof uploadUrl !== "string" || uploadUrl === "") {
		throw new DeployError("api", "VK did not return an upload_url", {
			code: "E_NO_UPLOAD_URL",
		});
	}

	options.onEvent?.({ type: "upload:start", total: archive.length });
	const uploadResponse = await runDeployPhase(
		"upload",
		config.uploadTimeoutSec ?? CONFIG_DEFAULTS.uploadTimeoutSec,
		config,
		options.signal,
		signal =>
			uploadBundle(uploadUrl, archive, {
				...httpOptions,
				signal,
				onProgress: (sent, total) =>
					options.onEvent?.({ type: "upload:progress", sent, total }),
			}),
	);
	options.onEvent?.({ type: "upload:done" });

	const uploadResponseB64 = Buffer.from(JSON.stringify(uploadResponse), "utf8").toString(
		"base64",
	);
	const task = await runDeployPhase(
		"create-task",
		requestTimeoutSec,
		config,
		options.signal,
		signal =>
			callApi(
				"apps.createGoHostingTask",
				{ ...taskParams, upload_response: uploadResponseB64 },
				{ ...apiOptions, signal },
			),
	);
	const version = task["version"];
	if (typeof version !== "number" || !Number.isSafeInteger(version) || version < 1) {
		throw new DeployError("api", "VK did not return a task version", {
			code: "E_NO_VERSION",
		});
	}
	options.onEvent?.({ type: "task:created", version });

	const queue = await waitForQueue({
		...apiOptions,
		appId: config.appId,
		version,
		timeoutMs: config.queueTimeoutSec * 1000,
		environments: queueEnvironments(config.environment),
		confirmCode: options.confirmCode,
		onQueueEvent: options.onQueueEvent,
	});

	const result: DeployResult = {
		dryRun: false,
		appId: config.appId,
		environment: config.environment,
		version,
		urls: queue.urls,
		testGroupUrl: queue.testGroupUrl,
		bundleBytes: archive.length,
		bundleFiles: files.size,
		durationMs: Date.now() - startedAt,
	};
	options.onEvent?.({ type: "deploy:success", result });
	return result;
}
