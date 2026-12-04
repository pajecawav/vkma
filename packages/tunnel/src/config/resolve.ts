/**
 * Config discovery and resolution.
 *
 * Discovery walks up from `cwd` (or the explicit `--config` path) and at
 * each directory checks `vkma-tunnel.config.{ts,mts,js,mjs,json}`. The
 * first file found wins and stops the search. There is deliberately no
 * merging between config files: one file is the whole truth.
 *
 * Layering: overrides (CLI flags / plugin options) > config file > defaults.
 * No environment layer by design: `OPENTUNNEL_API` is read natively by the
 * opentunnel client and `TUNNEL_TOKEN` by cloudflared itself.
 *
 * A provider's section is merged key by key: a flag or plugin option that
 * sets ONE `cloudflared` (or `opentunnel`) key must not discard the rest
 * of the file's section. A section beside another provider's id is an
 * error — the key would otherwise be silently ignored.
 *
 * A relative `cloudflared.binary` is made absolute here, against the
 * project (`settleBinaryPath`), so every surface hands the provider a path.
 */

import fs from "node:fs";
import path from "node:path";
import { Value } from "@sinclair/typebox/value";
import {
	CLOUDFLARED_PROVIDER,
	CONFIG_BASENAME,
	CONFIG_EXTENSIONS,
	DEFAULT_CLOUDFLARED_BINARY,
	DEFAULT_CLOUDFLARED_MODE,
	DEFAULT_CLOUDFLARED_PROTOCOL,
	DEFAULT_PROVIDER,
	type TunnelProviderId,
} from "../constants.ts";
import {
	abortedTunnelError,
	checkTunnelAbort,
	ConfigValidationError,
	TunnelError,
	type ConfigIssue,
} from "../errors.ts";
import { loadConfigFile, type LoadedConfigFile } from "./load.ts";
import {
	CONFIG_DEFAULTS,
	TunnelConfigSchema,
	type CloudflaredOptions,
	type ConfigSource,
	type OpentunnelOptionsInput,
	type ResolvedTunnelConfig,
	type ResolvedTunnelConfigMeta,
	type TunnelConfigInput,
} from "./schema.ts";

/**
 * A provider's section: it merges key by key across layers and belongs to
 * exactly one provider — `[config key, provider id]`.
 */
const SECTION_OWNERS = [
	["opentunnel", DEFAULT_PROVIDER],
	["cloudflared", CLOUDFLARED_PROVIDER],
] as const;

const SECTIONS: ReadonlySet<string> = new Set(SECTION_OWNERS.map(([key]) => key));

export interface ResolveTunnelConfigOptions {
	/** Directory to start discovery from. Default: `process.cwd()`. */
	readonly cwd?: string;
	/** Explicit config file path (`--config`); skips discovery. */
	readonly configPath?: string;
	/** Highest-precedence overrides (CLI flags, plugin options). */
	readonly overrides?: TunnelConfigInput;
	/** Cancels waiting for config evaluation. */
	readonly signal?: AbortSignal;
}

export interface ResolveTunnelConfigResult {
	readonly config: ResolvedTunnelConfig;
	readonly meta: ResolvedTunnelConfigMeta;
}

/** Full candidate list in priority order; first existing file wins. */
export function configCandidates(): string[] {
	return CONFIG_EXTENSIONS.map(ext => `${CONFIG_BASENAME}.${ext}`);
}

/** Finds the config file for a directory by walking up to the filesystem root. */
export function findConfigFile(cwd: string): string | undefined {
	let dir = path.resolve(cwd);
	for (;;) {
		for (const candidate of configCandidates()) {
			const candidatePath = path.join(dir, candidate);
			if (fs.existsSync(candidatePath)) {
				return candidatePath;
			}
		}
		const parent = path.dirname(dir);
		if (parent === dir) {
			return undefined;
		}
		dir = parent;
	}
}

/**
 * Discovers, loads, merges, and validates the tunnel configuration.
 * Throws {@link ConfigValidationError} with every problem at once.
 */
export async function resolveTunnelConfig(
	options: ResolveTunnelConfigOptions = {},
): Promise<ResolveTunnelConfigResult> {
	const cwd = options.cwd ?? process.cwd();

	const file = await discoverAndLoad(options.configPath, cwd, options.signal);
	checkTunnelAbort(options.signal);
	const sources: Partial<Record<keyof ResolvedTunnelConfig, ConfigSource>> = {};

	// Merge layers: file, then overrides. Later layers win.
	const merged: Record<string, unknown> = { ...file?.config };
	// `$schema` is editor metadata, not config.
	delete merged["$schema"];
	if (file) {
		for (const key of Object.keys(file.config)) {
			if (key === "$schema") {
				continue;
			}
			sources[key as keyof ResolvedTunnelConfig] = "config";
		}
	}
	// Which section keys a flag or a plugin option set: `section:key`. The
	// file's own keys are known from the file itself.
	const overrideSectionKeys = new Set<string>();
	for (const [key, value] of Object.entries(options.overrides ?? {})) {
		if (value === undefined) {
			continue;
		}
		// Sections merge, scalars replace: `--cloudflared-mode token` must
		// not drop the hostname the config file set in the same section.
		if (SECTIONS.has(key) && isRecord(value)) {
			// An explicit `undefined` inside a section means "not set", as one
			// at the top level does. Spread as it was, it erased the file's
			// value for that key.
			const defined = Object.fromEntries(
				Object.entries(value).filter(([, entry]) => entry !== undefined),
			);
			const fileSection = merged[key];
			merged[key] = {
				...(isRecord(fileSection) ? fileSection : {}),
				...defined,
			};
			for (const subKey of Object.keys(defined)) {
				overrideSectionKeys.add(`${key}:${subKey}`);
			}
		} else {
			merged[key] = value;
		}
		sources[key as keyof ResolvedTunnelConfig] = "override";
	}

	const issues = [...collectSchemaIssues(merged), ...collectSemanticIssues(merged)];
	if (issues.length > 0) {
		throw new ConfigValidationError(issues);
	}

	const cloudflaredSection = merged["cloudflared"];
	const config: ResolvedTunnelConfig = {
		provider: (merged["provider"] as TunnelProviderId | undefined) ?? CONFIG_DEFAULTS.provider,
		port: (merged["port"] as number | undefined) ?? CONFIG_DEFAULTS.port,
		host: (merged["host"] as string | undefined) ?? CONFIG_DEFAULTS.host,
		profile: merged["profile"] as string | undefined,
		// Passed through as accepted; the provider applies its defaults.
		opentunnel: merged["opentunnel"] as OpentunnelOptionsInput | undefined,
		cloudflared: isRecord(cloudflaredSection)
			? resolveCloudflared(
					settleBinaryPath(
						cloudflaredSection,
						overrideSectionKeys.has("cloudflared:binary"),
						file,
						cwd,
					),
				)
			: undefined,
	};

	return {
		config,
		meta: {
			configPath: file?.path,
			sources,
		},
	};
}

async function discoverAndLoad(
	configPath: string | undefined,
	cwd: string,
	signal?: AbortSignal,
): Promise<LoadedConfigFile | undefined> {
	checkTunnelAbort(signal);
	if (configPath) {
		if (!fs.existsSync(configPath)) {
			throw new TunnelError("config", `Config file not found: ${configPath}`);
		}
	}
	const found = configPath || findConfigFile(cwd);
	if (found === undefined) {
		return undefined;
	}
	if (signal === undefined) {
		return loadConfigFile(found);
	}
	let onAbort: () => void = () => undefined;
	const aborted = new Promise<never>((_, reject) => {
		onAbort = () => reject(abortedTunnelError(signal));
	});
	signal.addEventListener("abort", onAbort, { once: true });
	try {
		return await Promise.race([loadConfigFile(found), aborted]);
	} finally {
		signal.removeEventListener("abort", onAbort);
	}
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Makes a relative `cloudflared.binary` absolute, in a copy of its
 * section (the loaded config is not ours to mutate).
 *
 * "Relative" means "in this project": the config file's directory when
 * the file named it, the working directory — the Vite root for the
 * plugin — when a flag or an option did. Left alone, it was resolved
 * where the process happened to be launched, which for the plugin is not
 * the project. A bare name stays a name: it is looked up on PATH.
 */
function settleBinaryPath(
	section: Record<string, unknown>,
	fromOverride: boolean,
	file: LoadedConfigFile | undefined,
	cwd: string,
): Record<string, unknown> {
	const binary = section["binary"];
	if (
		typeof binary !== "string" ||
		path.isAbsolute(binary) ||
		(!binary.includes("/") && !binary.includes("\\"))
	) {
		return section;
	}
	const base = fromOverride || file === undefined ? cwd : path.dirname(file.path);
	return { ...section, binary: path.resolve(base, binary) };
}

/** Defaults for the `cloudflared` section (after schema validation). */
function resolveCloudflared(section: Record<string, unknown>): CloudflaredOptions {
	return {
		mode:
			(section["mode"] as CloudflaredOptions["mode"] | undefined) ?? DEFAULT_CLOUDFLARED_MODE,
		hostname: section["hostname"] as string | undefined,
		token: section["token"] as string | undefined,
		protocol:
			(section["protocol"] as CloudflaredOptions["protocol"] | undefined) ??
			DEFAULT_CLOUDFLARED_PROTOCOL,
		binary: (section["binary"] as string | undefined) ?? DEFAULT_CLOUDFLARED_BINARY,
	};
}

/**
 * Rules the schema cannot express: they relate two fields to each other.
 * Whether a token is PRESENT is checked where the environment is known
 * (the provider); here only the file and the overrides are.
 */
function collectSemanticIssues(data: Record<string, unknown>): ConfigIssue[] {
	const issues: ConfigIssue[] = [];
	const provider = (data["provider"] as string | undefined) ?? DEFAULT_PROVIDER;
	// Each section belongs to one provider: beside another provider's id it
	// would be a key the tunnel silently ignores.
	for (const [key, owner] of SECTION_OWNERS) {
		if (isRecord(data[key]) && provider !== owner) {
			issues.push({
				path: key,
				message: `the ${key} section needs ${JSON.stringify(owner)} as provider — provider is ${JSON.stringify(provider)}`,
			});
		}
	}
	const section = data["cloudflared"];
	if (isRecord(section)) {
		if (section["mode"] === "token" && section["hostname"] === undefined) {
			issues.push({
				path: "cloudflared.hostname",
				message:
					'required when cloudflared.mode is "token": the public hostname configured in the dashboard',
			});
		}
	}
	return issues;
}

function collectSchemaIssues(data: Record<string, unknown>): ConfigIssue[] {
	const issues: ConfigIssue[] = [];
	for (const error of Value.Errors(TunnelConfigSchema, data)) {
		issues.push({ path: error.path.replace(/^\//, "") || "(root)", message: error.message });
	}
	return dedupeIssues(issues);
}

function dedupeIssues(issues: ConfigIssue[]): ConfigIssue[] {
	const seen = new Set<string>();
	return issues.filter(issue => {
		const key = `${issue.path}:${issue.message}`;
		if (seen.has(key)) {
			return false;
		}
		seen.add(key);
		return true;
	});
}
