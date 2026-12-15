/**
 * CLI entry logic: command dispatch, event rendering, exit codes.
 *
 * Returns a process exit code instead of calling `process.exit`, so it is
 * testable. Exit codes:
 *   0 ok · 1 config/user · 2 network/timeout · 3 VK API · 130 aborted (SIGINT)
 */

import http from "node:http";
import { createRequire } from "node:module";
import { getAppTitle } from "../api/apps.ts";
import { deadlineSignal, type FetchLike } from "../api/client.ts";
import { assertTrustedHost } from "../api/destination.ts";
import { loginDeviceFlow } from "../api/oauth.ts";
import { awaitWithAbort } from "../api/retry.ts";
import { ENV_NAMES, normalizeEnvironment } from "../config/env.ts";
import { resolveConfig } from "../config/resolve.ts";
import {
	CONFIG_DEFAULTS,
	type ConfigSource,
	type DeployConfigInput,
	type ResolvedConfig,
	type ResolvedConfigMeta,
} from "../config/schema.ts";
import {
	credentialsPath,
	clearCredentials,
	loadCredentials,
	saveCredentials,
} from "../credentials/store.ts";
import {
	deployResolved,
	findDeployToken,
	type DeployEvent,
	type DeployOptions,
	type DeployResult,
	resolveToken,
} from "../deploy/flow.ts";
import {
	HostingQueueTimeoutError,
	queueEnvironments,
	waitForQueue,
	type QueueEvent,
} from "../deploy/queue.ts";
import { DeployError, isDeployError } from "../errors.ts";
import { paint } from "../logger/color.ts";
import { CliLogger, formatBytes, type LoggerMode } from "../logger/index.ts";
import { resolveBuildPaths } from "../preflight.ts";
import { createRedactor, diagnosticOrigin, redactConfig } from "../redact.ts";
import type { StatusKind } from "../status/index.ts";
import { parseArgv, type ParsedArgs } from "./args.ts";
import { completionScript, COMPLETION_SHELLS } from "./completions.ts";
import { COMMANDS, FLAGS, flagsFor, type Command } from "./flags.ts";
import { runInit } from "./init.ts";
import { openUrl } from "./opener.ts";
import { confirm, text } from "./prompt.ts";
import { nativeSetGlobalProxyFromEnv, resolveProxy, setupProxy } from "./proxy.ts";
import { StatusReporter } from "./status.ts";

/**
 * The version of the package this CLI is installed from, read where it
 * runs. A static JSON import would hand tsdown something to freeze into
 * `dist/package.js` at build time, and a build from before a version bump
 * then reports the previous release (`built-version.test.ts`).
 */
const { version: VERSION } = createRequire(import.meta.url)("../../package.json") as {
	version: string;
};

export interface MainOptions {
	readonly env?: Record<string, string | undefined>;
	readonly cwd?: string;
	readonly stdout?: { write(text: string): void; isTTY?: boolean; columns?: number };
	readonly stderr?: { write(text: string): void };
	readonly stdin?: { isTTY?: boolean };
	/** Prompt input stream injection (tests); defaults to process.stdin. */
	readonly input?: NodeJS.ReadableStream;
	readonly signal?: AbortSignal;
	readonly fetchImpl?: FetchLike;
	readonly sleep?: (ms: number) => Promise<void>;
	/** Browser opener injection point for tests; default opens a real tab. */
	readonly openUrl?: (url: string) => void;
	/** Proxy activation injection point (tests); defaults to Node's native
	 * `http.setGlobalProxyFromEnv` when the runtime provides it. */
	readonly setGlobalProxyFromEnv?: (envLike?: Record<string, string>) => unknown;
}

function renderHelp(command?: Command): string {
	const scope = command === "help" || command === "version" ? undefined : command;
	const rows = (scope === undefined ? FLAGS : flagsFor(scope)).map(flag => {
		const label = `${flag.name}${flag.alias === undefined ? "" : `, ${flag.alias}`}${flag.value === undefined ? "" : ` ${flag.value}`}`;
		const commands =
			scope === undefined && flag.commands !== COMMANDS
				? ` [${flag.commands.join(", ")}]`
				: "";
		return `  ${label.padEnd(27)} ${flag.description}${commands}`;
	});
	const policyHelp =
		scope === undefined || scope === "deploy"
			? "\nFor deploy, unset URL switches are prompted on a TTY (server defaults with\n--yes or --dry-run). Non-interactive deploys require explicit switches.\n"
			: "";

	return `vkma-deploy — deploy VK Mini Apps hosting (${VERSION})

Usage:
  vkma-deploy [deploy] [flags]     Deploy the app (default command)
  vkma-deploy wait <version>       Watch an existing deployment's hosting queue
  vkma-deploy init                 Create a TypeScript or JSON config
  vkma-deploy login                Authorize via browser, store the token
  vkma-deploy logout               Remove stored credentials
  vkma-deploy config               Print the resolved configuration
  vkma-deploy completions <shell>  Print shell completion (bash|zsh|fish)

${scope === undefined ? "Flags:" : `Flags for ${scope}:`}
${rows.join("\n")}
${policyHelp}

Config discovery (first found wins, walking up from cwd):
  vkma-deploy.config.{ts,mts,js,mjs,json}   preferred
  vk-hosting-config.json                    legacy upstream format

Env: VKMA_ACCESS_TOKEN, VKMA_APP_ID, VKMA_ENVIRONMENT, VKMA_TEST_GROUP,
     VKMA_TIMEOUT, VKMA_REQUEST_TIMEOUT, VKMA_UPLOAD_TIMEOUT
     (+ legacy MINI_APPS_*, CI_URLS aliases)

Exit codes: 0 ok · 1 config/user · 2 network/timeout · 3 VK API · 130 aborted
Docs: https://github.com/vkma-dev/vkma (packages/deploy)`;
}

export async function main(argv: readonly string[], options: MainOptions = {}): Promise<number> {
	const env = options.env ?? process.env;
	const cwd = options.cwd ?? process.cwd();
	const stdout = options.stdout ?? process.stdout;
	const stderr = options.stderr ?? process.stderr;
	const stdin = options.stdin ?? process.stdin;

	const parsed = parseArgv(argv);
	if (parsed.errors.length > 0) {
		for (const error of parsed.errors) {
			stderr.write(`error: ${error}\n`);
		}
		stderr.write(
			`Run vkma-deploy${parsed.explicitCommand === undefined ? "" : ` ${parsed.command}`} --help for usage.\n`,
		);
		return 1;
	}
	if (parsed.booleans.help || parsed.command === "help") {
		stdout.write(`${renderHelp(parsed.explicitCommand)}\n`);
		return 0;
	}
	if (parsed.booleans.version || parsed.command === "version") {
		stdout.write(`${VERSION}\n`);
		return 0;
	}
	if (parsed.command === "completions") {
		const shell = parsed.shell ?? "";
		if (!(COMPLETION_SHELLS as readonly string[]).includes(shell)) {
			stderr.write(`error: expected a shell argument: ${COMPLETION_SHELLS.join("|")}\n`);
			return 1;
		}
		stdout.write(completionScript(shell));
		return 0;
	}

	const mode = parsed.booleans.json ? "json" : parsed.booleans.quiet ? "quiet" : "pretty";
	const level = parsed.booleans.quiet ? "error" : parsed.booleans.verbose ? "debug" : "info";
	// Machine-readable output must never contain ANSI escapes, even when
	// stdout is a TTY (logger.step paints before emit; CI parsers choke).
	const color =
		mode !== "json" &&
		!parsed.booleans.noColor &&
		env["NO_COLOR"] === undefined &&
		stdout.isTTY === true;
	const logger = new CliLogger({
		mode,
		color,
		level,
		redactor: createRedactor(),
		stdout,
		stderr,
	});

	// Terminal status reports (OSC 7501): opt-in via --status, then gated
	// to real TTYs and no --json (src/cli/status).
	const status = new StatusReporter({
		stdout,
		enabled: parsed.booleans.status,
		json: mode === "json",
		app: "vkma-deploy",
		// Invariant #3 applies to status records too: a token that reached
		// the redactor (addSecret below) must not survive into a record.
		redact: text => logger.redactString(text),
	});

	const context = {
		...options,
		env,
		cwd,
		stdin,
		logger,
		mode,
		color,
		status,
	} satisfies RunContext;
	try {
		switch (parsed.command) {
			case "login":
				return await runLogin(parsed, context);
			case "logout":
				return await runLogout({ env, logger });
			case "config":
				return await runConfig(parsed, context);
			case "init":
				return await runInit(parsed, context, () => runLogin(parsed, context));
			case "wait":
				return await runWait(parsed, context);
			default:
				return await runDeploy(parsed, context);
		}
	} catch (error) {
		const reported =
			error instanceof HostingQueueTimeoutError ? withQueueRecovery(error, parsed) : error;
		logger.fail(reported, parsed.booleans.verbose);
		// A cancel (exit 130, incl. SIGINT) reads as an interrupt; any other
		// failure leaves an error record behind before the exit.
		status.failed(reported);
		return isDeployError(error) ? error.exitCode : 1;
	} finally {
		logger.dispose();
	}
}

function withQueueRecovery(error: HostingQueueTimeoutError, parsed: ParsedArgs): DeployError {
	const { appId, version, environment } = error.deployment;
	const trust = parsed.booleans.allowCustomHosts ? " --allow-custom-hosts" : "";
	const command = `vkma-deploy wait ${version} --app-id ${appId} --env ${environment}${trust}`;
	return new DeployError(
		"network",
		`${error.message}\nWatch the existing task with ${command} (same project and connection settings). If VK no longer sends its events, check the version in the VK dashboard before redeploying.`,
		{
			code: error.code,
			details: {
				...error.deployment,
				timeoutMs: error.timeoutMs,
				outcome: "unknown",
				command,
			},
			cause: error,
		},
	);
}

export interface RunContext extends MainOptions {
	readonly env: Record<string, string | undefined>;
	readonly cwd: string;
	readonly logger: CliLogger;
	readonly mode: LoggerMode;
	/** Colors resolved once in main() (TTY + pretty + NO_COLOR/--no-color). */
	readonly color: boolean;
	/** OSC 7501 reporter; silent unless `--status` on a real TTY. */
	readonly status: StatusReporter;
}

export function canPrompt(context: RunContext): boolean {
	return (
		context.stdin?.isTTY === true &&
		context.mode === "pretty" &&
		context.env["CI"] === undefined
	);
}

function deployOverrides(parsed: ParsedArgs): DeployConfigInput {
	return {
		environment:
			parsed.values.env === undefined ? undefined : normalizeEnvironment(parsed.values.env),
		testGroupName: parsed.values.testGroup,
		queueTimeoutSec: parsed.values.timeout,
		requestTimeoutSec: parsed.values.requestTimeout,
		uploadTimeoutSec: parsed.values.uploadTimeout,
		updateProd: parsed.booleans.updateProd,
		updateDev: parsed.booleans.updateDev,
	};
}

function unsetSwitchPolicy(
	parsed: ParsedArgs,
	context: RunContext,
): "prompt" | "required" | "server-default" {
	if (parsed.booleans.dryRun) {
		return "server-default";
	}
	if (!canPrompt(context)) {
		return "required";
	}
	return parsed.booleans.yes ? "server-default" : "prompt";
}

async function runDeploy(parsed: ParsedArgs, context: RunContext): Promise<number> {
	const { logger, env, cwd, color, status } = context;
	const stdin = context.stdin ?? { isTTY: false };
	// The terminal record exists before any prompt can appear: resolution
	// failures then end on an error record from main()'s catch.
	status.working("Reading config…");
	const { config, meta } = await resolveConfig({
		cwd,
		configPath: parsed.values.config,
		env,
		overrides: deployOverrides(parsed),
	});
	logger.setCiUrls(meta.ciUrls);
	const interactiveRun = canPrompt(context);
	if (!parsed.booleans.dryRun) {
		assertTrustedHost(
			config.apiHost,
			CONFIG_DEFAULTS.apiHost,
			"API host",
			parsed.booleans.allowCustomHosts,
		);
	}

	// Route all CLI traffic through the configured proxy (flag > env >
	// config) before any network call happens.
	setupProxy(
		{ flagProxy: parsed.values.proxy, configProxy: config.proxy, env },
		logger,
		context.setGlobalProxyFromEnv ?? nativeSetGlobalProxyFromEnv()?.bind(http),
	);

	// Defense in depth: register every token this run may print, so both
	// the redactor's exact-value layer and the regex layer are live.
	if (config.accessToken !== undefined && config.accessToken !== "") {
		logger.addSecret(config.accessToken);
	}
	const stored = await loadCredentials(env);
	if (stored !== undefined) {
		logger.addSecret(stored.accessToken);
	}

	// --interactive fills only what is still missing; it never overrides an
	// explicit flag, env var, or config value.
	let effectiveConfig = config;
	if (
		parsed.booleans.interactive &&
		interactiveRun &&
		config.environment !== "production" &&
		config.testGroupName === undefined
	) {
		const wantsGroup = await promptWithStatus(
			status,
			"question",
			"Deploy into a test group?",
			() =>
				confirm("Deploy into a test group?", false, {
					signal: context.signal,
					stdin,
					input: context.input,
					output: context.stdout,
				}),
		);
		if (wantsGroup) {
			const name = await promptWithStatus(status, "question", "Test group name", () =>
				text("Test group name:", {
					signal: context.signal,
					stdin,
					input: context.input,
					output: context.stdout,
				}),
			);
			if (name !== "") {
				effectiveConfig = { ...config, testGroupName: name };
			}
		}
	}

	// Update-flag triage: explicit (config/env/flag) > TTY confirm > error.
	// Upstream's bin wrapper asks these questions unconditionally and then
	// clobbers explicit config values with the answers; here prompts fire
	// only for flags no layer provided, each answer is recorded as the
	// "prompt" source so it reaches the wire params, --yes/--dry-run keep
	// the VK server default, and non-interactive runs fail fast instead of
	// deploying on silently inherited server defaults.
	const prodUndecided = config.environment !== "dev" && meta.sources["updateProd"] === undefined;
	const devUndecided =
		config.environment !== "production" && meta.sources["updateDev"] === undefined;
	const switchPolicy = unsetSwitchPolicy(parsed, context);
	let effectiveMeta = meta;
	if (prodUndecided || devUndecided) {
		if (switchPolicy === "required") {
			const hints = [
				prodUndecided ? "--update-prod or --no-update-prod" : undefined,
				devUndecided ? "--update-dev or --no-update-dev" : undefined,
			].filter((hint): hint is string => hint !== undefined);
			throw new DeployError(
				"user",
				`URL-switch policy is not set and this run is not interactive: pass ${hints.join(" and ")} (or set updateProd/updateDev in the config; legacy: update_prod/update_dev) — VK's server default must not decide whether live URLs switch`,
				{ code: "E_UPDATE_FLAG_REQUIRED" },
			);
		}
		// --yes/--dry-run keep the flags unset: prompts stay silent and the
		// plan reports the VK server default (upstream `noprompt` parity).
		if (switchPolicy === "prompt") {
			const sources = { ...meta.sources };
			if (prodUndecided) {
				// Declining means "do not switch URLs" (update_prod=0), not
				// "cancel". Only the final Deploy? prompt cancels the run.
				// Yellow: the same caution color the logger uses for the
				// "production URLs will switch" warning. One semantic, and
				// the safe dev question stays neutral for contrast.
				effectiveConfig = {
					...effectiveConfig,
					updateProd: await promptWithStatus(
						status,
						"question",
						"Update production URLs?",
						() =>
							confirm("Update production URLs?", true, {
								signal: context.signal,
								stdin,
								input: context.input,
								output: context.stdout,
								questionColor: color ? "yellow" : undefined,
							}),
					),
				};
				sources["updateProd"] = "prompt";
			}
			if (devUndecided) {
				effectiveConfig = {
					...effectiveConfig,
					updateDev: await promptWithStatus(status, "question", "Update dev URLs?", () =>
						confirm("Update dev URLs?", true, {
							signal: context.signal,
							stdin,
							input: context.input,
							output: context.stdout,
						}),
					),
				};
				sources["updateDev"] = "prompt";
			}
			effectiveMeta = { ...meta, sources };
		}
	}

	// Event 205 cannot be pre-configured: VK sends the confirmation code to
	// the developer mid-queue, so this prompt is unconditional for real
	// interactive terminals (AGENTS.md invariant #5), no --interactive
	// required. Everything else fails fast with the queue's explanatory
	// user error instead of hanging on readline: non-TTY, --json/--quiet,
	// --yes, and CI runs, including pseudo-TTY CI (docker run -t and
	// friends), which used to block forever.
	const confirmCode =
		interactiveRun && !parsed.booleans.yes
			? async () => {
					logger.spinnerStop();
					logger.info(
						"Please, confirm deploy on your phone (VK sent a confirmation code).",
					);
					// Variable the terminal can see mid-queue: this wait has
					// no logger spinner of its own (it goes through the
					// queue's), so the report is the only live signal here.
					const code = await promptWithStatus(
						status,
						"question",
						"Enter the confirmation code VK sent you on the phone",
						() =>
							text("Confirmation code:", {
								signal: context.signal,
								stdin,
								input: context.input,
								output: context.stdout,
							}),
					);
					if (code === "") {
						// An empty answer means the user refuses to continue,
						// a cancel, not a config problem (exit 130).
						throw new DeployError(
							"aborted",
							"Confirmation code declined — deploy canceled (event 205)",
							{ code: "E_ABORTED" },
						);
					}
					return code;
				}
			: undefined;

	// The plan names the app when a token can fetch its title. Decoration
	// only: a dry run stays offline by contract and --quiet prints no plan,
	// so neither pays for the lookup.
	const appName =
		parsed.booleans.dryRun || context.mode === "quiet"
			? undefined
			: await lookupAppName(effectiveConfig, effectiveMeta, context);

	renderDeployPlan(logger, context.mode, effectiveConfig, effectiveMeta, color, appName);
	status.working(deployStatusMsg(effectiveConfig));

	// Pre-deploy confirmation: interactive humans get a last look at where
	// the deploy goes before anything leaves the machine. Auto-skipped for
	// --yes/--dry-run, CI (CI env var), non-TTY stdin, and json/quiet modes
	// (pipelines stay parseable).
	if (!parsed.booleans.yes && interactiveRun && !parsed.booleans.dryRun) {
		const proceed = await promptWithStatus(status, "question", "Deploy?", () =>
			confirm("Deploy?", true, {
				signal: context.signal,
				stdin,
				input: context.input,
				output: context.stdout,
			}),
		);
		if (!proceed) {
			// A cancel, not an error: nothing was uploaded (exit 130).
			throw new DeployError("aborted", "Deploy canceled before upload", {
				code: "E_ABORTED",
			});
		}
	}

	const deployOptions: DeployOptions = {
		env,
		signal: context.signal,
		fetchImpl: context.fetchImpl,
		sleep: context.sleep,
		confirmCode,
		dryRun: parsed.booleans.dryRun,
		allowCustomHosts: parsed.booleans.allowCustomHosts,
		onEvent: event => {
			renderDeployEvent(logger, event);
			reportDeployStatus(status, event);
		},
		onQueueEvent: event => {
			renderQueueEvent(logger, event);
			reportQueueStatus(status, event);
		},
	};

	// The config is already resolved above; deployResolved skips the second
	// discovery + TS temp-file pass that deploy() would perform.
	const result = await deployResolved(
		{ config: effectiveConfig, meta: effectiveMeta },
		deployOptions,
		cwd,
	);
	if (parsed.booleans.dryRun) {
		logger.info("Dry run: no upload was performed.", { result });
		// The dry-run flow returns early without the deploy:success event,
		// so the terminal record is closed here (spec: leave a final record).
		status.done(dryRunStatusMsg(result));
	}
	return 0;
}

async function runWait(parsed: ParsedArgs, context: RunContext): Promise<number> {
	const { logger, env, cwd, status } = context;
	const version = parsed.taskVersion;
	if (version === undefined) {
		throw new DeployError("user", "wait requires a hosting task version", {
			code: "E_NO_VERSION",
		});
	}
	const { config, meta } = await resolveConfig({
		cwd,
		env,
		configPath: parsed.values.config,
		overrides: { appId: parsed.values.appId, queueTimeoutSec: parsed.values.timeout },
	});
	if (!Number.isSafeInteger(config.appId) || config.appId < 1) {
		throw new DeployError("user", "Set an app ID using --app-id, VKMA_APP_ID, or the config.", {
			code: "E_NO_APP_ID",
		});
	}
	const environment =
		parsed.values.env === undefined
			? config.environment
			: normalizeEnvironment(parsed.values.env);
	assertTrustedHost(
		config.apiHost,
		CONFIG_DEFAULTS.apiHost,
		"API host",
		parsed.booleans.allowCustomHosts,
	);
	setupProxy(
		{ flagProxy: parsed.values.proxy, configProxy: config.proxy, env },
		logger,
		context.setGlobalProxyFromEnv ?? nativeSetGlobalProxyFromEnv()?.bind(http),
	);
	const accessToken = await resolveToken(config, meta, env);
	logger.addSecret(accessToken);
	logger.setCiUrls(meta.ciUrls);
	const description = `app ${config.appId}, version ${version} (${environment})`;
	status.working(`Watching ${description}`);
	logger.spinnerStart(`Watching ${description}…`);
	try {
		const result = await waitForQueue({
			appId: config.appId,
			version,
			environments: queueEnvironments(environment),
			timeoutMs: config.queueTimeoutSec * 1000,
			signal: context.signal,
			accessToken,
			apiHost: config.apiHost,
			apiVersion: config.apiVersion,
			fetchImpl: context.fetchImpl,
			sleep: context.sleep,
			onEvent: event => renderDeployEvent(logger, { type: "http", event }),
			onQueueEvent: event => {
				renderQueueEvent(logger, event);
				reportQueueStatus(status, event);
			},
		});
		logger.spinnerStop();
		logger.emit({
			level: "info",
			event: "wait:complete",
			message: `Hosting queue finished for ${description}`,
			data: { appId: config.appId, version, environment, ...result },
		});
		status.done(`Hosting queue finished for ${description}`);
		return 0;
	} catch (error) {
		if (isDeployError(error) && error.code === 205) {
			throw new DeployError(
				"user",
				`VK requires a confirmation code for ${description}. Check the pending approval in VK; wait did not submit a code or create a new task.`,
				{ code: 205, details: { appId: config.appId, version, environment } },
			);
		}
		throw error;
	}
}

async function runLogin(parsed: ParsedArgs, context: RunContext): Promise<number> {
	const { logger, env, cwd, status } = context;
	const stdin = context.stdin ?? { isTTY: false };
	// Resolution demands neither deploy completeness nor appId. Login
	// asks for the app itself, so a missing appId is a login concern:
	// --interactive prompts for it, everything else gets guidance.
	const { config } = await resolveConfig({
		cwd,
		configPath: parsed.values.config,
		env,
	});
	assertTrustedHost(
		config.oauthHost,
		CONFIG_DEFAULTS.oauthHost,
		"OAuth host",
		parsed.booleans.allowCustomHosts,
	);
	// Login talks to the OAuth endpoints. Proxy routing applies here too.
	setupProxy(
		{ flagProxy: parsed.values.proxy, configProxy: config.proxy, env },
		logger,
		context.setGlobalProxyFromEnv ?? nativeSetGlobalProxyFromEnv()?.bind(http),
	);

	let appId = config.appId;
	if (!Number.isInteger(appId) || appId < 1) {
		if (parsed.booleans.interactive && canPrompt(context)) {
			const answer = await promptWithStatus(
				status,
				"question",
				"Enter the app ID to authorize",
				() =>
					text("App ID to authorize:", {
						signal: context.signal,
						stdin,
						input: context.input,
						output: context.stdout,
					}),
			);
			appId = Number.parseInt(answer, 10);
		}
		if (!Number.isInteger(appId) || appId < 1) {
			throw new DeployError(
				"user",
				"appId is required for login: set it in the config or VKMA_APP_ID, or run with --interactive.",
				{
					code: "E_NO_APP_ID",
				},
			);
		}
	}

	status.working(`Authorizing app ${appId} via the browser flow`);
	const result = await loginDeviceFlow({
		appId,
		oauthHost: config.oauthHost,
		oauthClientId: config.oauthClientId,
		signal: context.signal,
		fetchImpl: context.fetchImpl,
		sleep: context.sleep,
		onEvent: event => renderDeployEvent(logger, { type: "http", event }),
		onAuthUrl: url => {
			logger.authLink(url, canPrompt(context));
			// From here until the flow resolves, the user (not the CLI) is
			// the limiting step; the spec kind is exactly `auth`.
			status.blocked("auth", "Waiting for the authorization to be approved");
		},
		// The browser opens only in interactive runs; CI/tests/pipe stdin
		// just get the printed URL.
		openBrowser: canPrompt(context) ? (context.openUrl ?? openUrl) : undefined,
	});

	const savedTo = await saveCredentials(
		{ accessToken: result.accessToken, expiresIn: result.expiresIn },
		env,
	);
	logger.addSecret(result.accessToken);
	logger.step(`Token saved to ${savedTo}`);
	logger.info("Credentials file is mode 0600. For CI use the VKMA_ACCESS_TOKEN env variable.");
	status.done(`Token saved to ${savedTo}`);
	return 0;
}

async function runLogout(context: {
	env: Record<string, string | undefined>;
	logger: CliLogger;
}): Promise<number> {
	const removed = await clearCredentials(context.env);
	if (removed) {
		context.logger.step(`Removed ${credentialsPath(context.env)}`);
	} else {
		context.logger.info(`No stored credentials at ${credentialsPath(context.env)}`);
	}
	// Read-only fallback is a public promise, so logout must not touch the
	// upstream vault. But silently still deploying with it after "logging
	// out" would be a trust trap, so say it out loud.
	const remaining = await loadCredentials(context.env);
	if (remaining?.source === "upstream-configstore") {
		context.logger.warn(
			"The upstream tool's token is still installed and remains usable as a fallback. Delete the upstream configstore vault to log out completely.",
		);
	}
	return 0;
}

async function runConfig(parsed: ParsedArgs, context: RunContext): Promise<number> {
	const { logger, env, cwd } = context;
	const { config, meta } = await resolveConfig({
		cwd,
		configPath: parsed.values.config,
		env,
		overrides: deployOverrides(parsed),
	});

	const safeConfig = redactConfig(config);
	const token = await findDeployToken(config, meta, env);
	const proxy = resolveProxy({ flagProxy: parsed.values.proxy, configProxy: config.proxy, env });
	const proxyAvailable =
		context.setGlobalProxyFromEnv !== undefined || nativeSetGlobalProxyFromEnv() !== undefined;
	const switchPolicy = unsetSwitchPolicy(parsed, context);
	const effective = {
		cwd,
		configPath: meta.configPath ?? null,
		paths: resolveBuildPaths(config, cwd),
		token: {
			source: token?.source ?? "missing",
			envVar:
				token?.source === "env"
					? ENV_NAMES.accessToken.find(name => Boolean(env[name]))
					: undefined,
		},
		proxy:
			proxy === undefined
				? null
				: {
						source: proxy.source,
						origin: diagnosticOrigin(proxy.url),
						status: proxyAvailable ? "configured" : "unsupported",
					},
		urlSwitch: {
			production: explainUrlSwitch(
				config.environment !== "dev",
				config.updateProd,
				meta.sources.updateProd,
				switchPolicy,
			),
			dev: explainUrlSwitch(
				config.environment !== "production",
				config.updateDev,
				meta.sources.updateDev,
				switchPolicy,
			),
		},
	};
	if (parsed.booleans.json) {
		logger.info("config", { config: safeConfig, meta, effective });
		return 0;
	}

	const origin = meta.configPath ?? "no config file (defaults + env)";
	logger.info(`Config: ${origin}${meta.legacy ? " [legacy vk-hosting-config.json]" : ""}`);
	logger.info(`Project: ${cwd}`);
	if (meta.ciUrls) {
		logger.info("CI_URLS is set: URL output uses raw keys");
	}
	logger.info(
		effective.token.source === "missing"
			? "Token: missing (run vkma-deploy login or set VKMA_ACCESS_TOKEN)"
			: `Token: *** (${effective.token.envVar ?? effective.token.source})`,
	);
	logger.info(
		effective.proxy === null
			? "Proxy: none configured"
			: `Proxy: ${effective.proxy.origin} (${effective.proxy.source}${proxyAvailable ? "; NO_PROXY honored" : "; unavailable on this runtime"})`,
	);
	logger.info(
		`URL switch: prod ${formatUrlSwitch(effective.urlSwitch.production)} · dev ${formatUrlSwitch(effective.urlSwitch.dev)}`,
	);
	for (const warning of meta.warnings) {
		logger.warn(warning);
	}
	for (const [key, value] of Object.entries(safeConfig)) {
		if (
			key === "accessToken" ||
			key === "proxy" ||
			key === "updateProd" ||
			key === "updateDev"
		) {
			continue;
		}
		const source = meta.sources[key as keyof ResolvedConfig];
		const suffix = source === undefined ? "" : `  (${source})`;
		const shown =
			key === "staticPath"
				? effective.paths.staticPath
				: key === "bundle"
					? effective.paths.bundlePath
					: value;
		logger.info(
			`  ${key} = ${shown === undefined ? "(unset)" : JSON.stringify(shown)}${suffix}`,
		);
	}
	return 0;
}

function explainUrlSwitch(
	targeted: boolean,
	value: boolean | undefined,
	source: ConfigSource | undefined,
	policy: ReturnType<typeof unsetSwitchPolicy>,
) {
	return {
		behavior: !targeted
			? ("not-targeted" as const)
			: value === undefined
				? policy
				: ("explicit" as const),
		value: value ?? null,
		source: source ?? null,
	};
}

function formatUrlSwitch(switchState: ReturnType<typeof explainUrlSwitch>): string {
	switch (switchState.behavior) {
		case "not-targeted":
			return "not targeted";
		case "prompt":
			return "will prompt";
		case "required":
			return "explicit choice required";
		case "server-default":
			return "server default";
		case "explicit":
			return urlSwitchLabel(switchState.value ?? undefined, switchState.source ?? undefined);
	}
}

/**
 * One URL-switch cell: the value and where it came from, or the server default.
 */
function urlSwitchLabel(value: boolean | undefined, source: ConfigSource | undefined): string {
	if (value === undefined) {
		return "server default";
	}
	return `${value ? "yes" : "no"}${source === undefined ? "" : ` (${source})`}`;
}

/**
 * Prints where the deploy is going, always logged (NDJSON event in json
 * mode), so pipelines can audit targets even though they skip the prompt.
 * `appName` is set only when VK answered the title lookup.
 */
function renderDeployPlan(
	logger: CliLogger,
	mode: LoggerMode,
	config: ResolvedConfig,
	meta: ResolvedConfigMeta,
	color: boolean,
	appName: string | undefined,
): void {
	const target =
		config.environment === "production"
			? "production"
			: config.environment === "dev"
				? "dev"
				: "production + dev";
	const endpoints = Object.entries(config.endpoints)
		.map(([platform, endpoint]) => `${platform}=${endpoint}`)
		.join(", ");
	const plan = {
		appId: config.appId,
		name: appName ?? null,
		configPath: meta.configPath ?? null,
		environment: config.environment,
		updateProd: config.updateProd ?? null,
		updateDev: config.updateDev ?? null,
		testGroupName: config.testGroupName ?? null,
		bundle: config.bundle ?? config.staticPath ?? null,
		endpoints: config.endpoints,
	};
	if (mode === "json") {
		logger.info("deploy plan", { plan });
		return;
	}
	const prod = urlSwitchLabel(config.updateProd, meta.sources["updateProd"]);
	const dev = urlSwitchLabel(config.updateDev, meta.sources["updateDev"]);
	const policy = `  URL switch: prod ${prod} · dev ${dev}`;
	const message = [
		"Deploy plan:",
		`  app:        ${String(config.appId)}${meta.configPath === undefined ? "" : `  (${meta.configPath})`}`,
		// No fetched title, no line: the id alone is a complete plan.
		...(appName === undefined ? [] : [`  name:       ${appName}`]),
		`  target:     ${target}  (environment: ${config.environment})`,
		policy,
		`  test group: ${config.testGroupName ?? "—"}`,
		`  bundle:     ${config.bundle ?? config.staticPath ?? "—"} · endpoints: ${endpoints}`,
	].join("\n");
	logger.emit({ level: "info", event: "info", message }, text =>
		color
			? text.replace(
					policy,
					() =>
						`  URL switch: prod ${config.updateProd === true ? paint(prod, "yellow", true) : prod} · dev ${dev}`,
				)
			: text,
	);
	if (
		config.updateProd === true &&
		(config.environment === "production" || config.environment === "both")
	) {
		logger.warn("production URLs will switch to the new version");
	}
	// Only warn when every relevant switch is an explicit no. Unset flags
	// may still switch URLs via the VK server default.
	const relevantSwitches = [
		config.environment !== "dev" ? config.updateProd : undefined,
		config.environment !== "production" ? config.updateDev : undefined,
	].filter((value): value is boolean => value !== undefined);
	if (relevantSwitches.length > 0 && relevantSwitches.every(value => !value)) {
		logger.warn("no URLs will switch to the new version — the upload alone creates it");
	}
}

/**
 * The app's title for the deploy plan, or undefined. Decoration: no
 * token, an unknown app, a VK error or a network failure all mean "no
 * name" and never fail the deploy — the flow reports a real problem (a
 * missing token included) at its own point. Ctrl+C is the one exception:
 * a cancel is not a missing title.
 */
async function lookupAppName(
	config: ResolvedConfig,
	meta: ResolvedConfigMeta,
	context: RunContext,
): Promise<string | undefined> {
	try {
		const signal = deadlineSignal(context.signal, Date.now() + 1500);
		const title = await awaitWithAbort(
			getAppTitle(config.appId, {
				accessToken: await resolveToken(config, meta, context.env),
				apiHost: config.apiHost,
				apiVersion: config.apiVersion,
				signal,
				fetchImpl: context.fetchImpl,
				sleep: context.sleep,
				// One attempt: a decoration must not put the deploy through a
				// backoff sequence over a missing title.
				maxAttempts: 1,
				onEvent: event => renderDeployEvent(context.logger, { type: "http", event }),
			}),
			signal,
		);
		return title === undefined ? undefined : singleLine(title);
	} catch (error) {
		if (context.signal?.aborted === true) {
			throw error;
		}
		return undefined;
	}
}

/**
 * The title is remote data, never terminal control: control characters
 * (escapes, newlines, bidi overrides) are replaced with a space.
 */
// Stripping control characters is this regex's entire job — the lint
// rule cannot know that (same as the OSC 7501 report formatter).
// oxlint-disable-next-line eslint/no-control-regex
const CONTROL_CHARS = /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g;

/** Collapses remote text onto one printable line; undefined when nothing is left. */
function singleLine(value: string): string | undefined {
	const line = value.replace(CONTROL_CHARS, " ").replace(/\s+/g, " ").trim();
	return line === "" ? undefined : line;
}

function renderResolve(logger: CliLogger, _config: ResolvedConfig, meta: ResolvedConfigMeta): void {
	for (const warning of meta.warnings) {
		logger.warn(warning);
	}
	logger.debug(
		meta.configPath === undefined
			? "No config file found; using env + defaults"
			: `Using config file: ${meta.configPath}`,
	);
}

function renderDeployEvent(logger: CliLogger, event: DeployEvent): void {
	switch (event.type) {
		case "config:resolved":
			renderResolve(logger, event.config, event.meta);
			break;
		case "token:resolved": {
			const labels: Record<string, string> = {
				env: "environment variable",
				config: "config file",
				vkma: "vkma credentials store",
				"upstream-configstore": "upstream configstore (drop-in fallback)",
			};
			logger.info(`Access token: ${labels[event.source] ?? event.source}`);
			break;
		}
		case "preflight:done":
			logger.step(
				event.endpointFiles.length > 0
					? `Preflight passed (${event.endpointFiles.length} endpoint files checked)`
					: "Preflight passed (no endpoint files to check)",
			);
			break;
		case "zip:done":
			logger.step(
				`Bundle: ${formatBytes(event.archiveBytes)} zip (${formatBytes(event.bytes)} sources, ${event.files} files)`,
			);
			break;
		case "upload:start":
			logger.spinnerStart(`Uploading bundle (${formatBytes(event.total)})`);
			break;
		case "upload:progress":
			logger.progress(event.sent, event.total);
			break;
		case "upload:done":
			logger.spinnerStop();
			logger.step("Bundle uploaded");
			// The hosting backend keeps processing the uploaded archive
			// before createGoHostingTask returns (tens of seconds for
			// large bundles). Without a spinner here the CLI looks hung.
			// The finished 100% bar stays on screen; the spinner runs on
			// its own line. task:created swaps this text, not a new line.
			logger.spinnerStart("Hosting is processing the upload…");
			break;
		case "task:created":
			logger.info(`Hosting task created (version ${String(event.version)})`);
			// Feedback while long-polling: without it the CLI looks hung
			// between task creation and the first queue event (a real-world
			// report confused this silence for a deadlock).
			logger.spinnerStart("Waiting for hosting queue…");
			break;
		case "deploy:success":
			logger.spinnerStop();
			renderSuccess(logger, event.result);
			break;
		case "http": {
			const part = event.event;
			if (part.kind === "request") {
				logger.debug(
					`${part.method ?? "GET"} ${part.url ?? ""}${part.target ?? ""}`.trim(),
					{
						request: part,
					},
				);
			} else if (part.kind === "response") {
				logger.debug(`← ${String(part.status ?? "?")}`, {
					request: part,
				});
			} else {
				const attempt =
					part.attempt === undefined
						? ""
						: ` ${String(part.attempt)}/${String(part.maxAttempts ?? "?")}:`;
				logger.debug(`↻${attempt} ${part.error ?? ""}`.trim(), {
					request: part,
				});
			}
			break;
		}
	}
}

/** Stops the queue spinner for a print, resuming it if it was running. */
function pauseQueueSpinner(logger: CliLogger, print: () => void): void {
	const wasSpinning = logger.spinnerActive;
	logger.spinnerStop();
	print();
	if (wasSpinning) {
		logger.spinnerStart("Waiting for hosting queue…");
	}
}

function renderQueueEvent(logger: CliLogger, event: QueueEvent): void {
	if (event.urlUpdate !== undefined) {
		const update = event.urlUpdate;
		pauseQueueSpinner(logger, () => {
			logger.urlsBlock(update.isProduction ? "production" : "dev", update.urls);
		});
		return;
	}
	// 205 renders only after a successful apps.confirmDeploy. The prompt
	// already stopped the spinner, so resume it unconditionally.
	if (event.code === 205) {
		logger.spinnerStop();
		logger.info("Confirmation code accepted");
		logger.spinnerStart("Waiting for hosting queue…");
		return;
	}
	switch (event.code) {
		case 200:
			pauseQueueSpinner(logger, () => logger.info("Hosting reported deploy success"));
			break;
		case 202:
			logger.debug("Environment skipped by server");
			break;
		case 203:
			pauseQueueSpinner(logger, () =>
				logger.actionRequired("Confirm the deploy on your phone (push notification sent)"),
			);
			break;
		case 204:
			pauseQueueSpinner(logger, () => logger.step("Deploy confirmed"));
			break;
		case 206:
			if (event.testGroupUrl !== undefined) {
				const url = event.testGroupUrl;
				pauseQueueSpinner(logger, () =>
					logger.info(`Test group URL: ${singleLine(url) ?? "—"}`),
				);
			}
			break;
		default:
			logger.debug(`Queue event ${String(event.code)}`);
	}
}

function renderSuccess(logger: CliLogger, result: DeployResult): void {
	if (result.dryRun) {
		logger.step(
			`Dry run OK: bundle ${formatBytes(result.bundleBytes ?? 0)} is ready (no network calls were made)`,
		);
		return;
	}
	logger.emit({
		level: "info",
		event: "deploy:success",
		message: "Deploy finished",
		data: result,
	});
	logger.step(
		`Deploy complete: version ${String(result.version)} in ${(result.durationMs / 1000).toFixed(1)}s`,
	);
	if (result.testGroupUrl !== undefined) {
		logger.info(`Test group URL: ${singleLine(result.testGroupUrl) ?? "—"}`);
	}
}

// -- OSC 7501 status mapping ---------------------------------------------

/** One-line terminal record text for the deploy target. */
function deployStatusMsg(config: ResolvedConfig): string {
	const target =
		config.environment === "production"
			? "production"
			: config.environment === "dev"
				? "dev"
				: "production + dev";
	const group =
		config.testGroupName === undefined ? "" : ` (test group: ${config.testGroupName})`;
	return `Deploying app ${config.appId} to ${target}${group}`;
}

/** One-line terminal record text for a finished dry run. */
function dryRunStatusMsg(result: DeployResult): string {
	return `Dry run passed (bundle ${formatBytes(result.bundleBytes ?? 0)} is ready)`;
}

/**
 * DeployEvent stream → status records. Silent by design for the fast
 * informational events (config/token resolution, HTTP retries) the
 * terminal would only flip through.
 */
function reportDeployStatus(status: StatusReporter, event: DeployEvent): void {
	switch (event.type) {
		case "preflight:done":
			status.working("Zipping the bundle…");
			break;
		case "upload:start":
			status.working(`Uploading the bundle (${formatBytes(event.total)})…`, 0);
			break;
		case "upload:progress":
			status.working(
				`Uploading the bundle (${formatBytes(event.total)})…`,
				Math.floor((event.sent / Math.max(event.total, 1)) * 100),
			);
			break;
		case "upload:done":
			status.working("Hosting is processing the upload…");
			break;
		case "task:created":
			status.working(`Waiting for the hosting queue (version ${event.version})…`);
			break;
		case "deploy:success": {
			const result = event.result;
			status.done(
				result.dryRun ? dryRunStatusMsg(result) : `Deployed version ${result.version}`,
			);
			break;
		}
	}
}

/**
 * QueueEvent → status: the pushing-based phone confirmation is the one
 * genuine blocked state mid-queue; every other event is covered by the
 * surrounding reports.
 */
function reportQueueStatus(status: StatusReporter, event: QueueEvent): void {
	if (event.code === 203) {
		status.blocked("permission", "Confirm the deploy on your phone");
		return;
	}
	if (event.code === 204) {
		status.resume();
	}
}

/**
 * Wraps one interactive prompt so the terminal sees `blocked` while it
 * waits for the user and the previous `working` record again after.
 */
export async function promptWithStatus<T>(
	status: StatusReporter,
	kind: StatusKind,
	message: string,
	run: () => Promise<T>,
): Promise<T> {
	status.blocked(kind, message);
	try {
		return await run();
	} finally {
		status.resume();
	}
}
