/**
 * Hand-rolled argv parser: subcommands, value flags, --flag=value,
 * --no-* negations, and short options. Unknown flags are errors, not noise.
 */

import { MAX_QUEUE_TIMEOUT_SEC } from "../constants.ts";
import {
	COMMANDS,
	FLAGS_BY_TOKEN,
	INIT_FORMATS,
	type Command,
	type Flag,
	type InitFormat,
} from "./flags.ts";

/** Endpoint platforms accepted by `--endpoints` (init). */
export const ENDPOINT_PLATFORMS = ["mobile", "mvk", "web"] as const;
export type EndpointPlatform = (typeof ENDPOINT_PLATFORMS)[number];

export interface ParsedArgs {
	readonly command: Command;
	readonly explicitCommand?: Command;
	readonly shell?: string;
	readonly taskVersion?: number;
	readonly values: {
		readonly env?: string;
		readonly config?: string;
		readonly timeout?: number;
		readonly requestTimeout?: number;
		readonly uploadTimeout?: number;
		readonly testGroup?: string;
		readonly proxy?: string;
		readonly appId?: number;
		/** init only */
		readonly staticPath?: string;
		/** init only */
		readonly endpoints?: readonly EndpointPlatform[];
		readonly format?: InitFormat;
	};
	readonly booleans: {
		readonly allowCustomHosts: boolean;
		readonly dryRun: boolean;
		readonly interactive: boolean;
		readonly yes: boolean;
		readonly verbose: boolean;
		readonly quiet: boolean;
		readonly json: boolean;
		readonly noColor: boolean;
		/** Opt-in `--status`: OSC 7501 terminal status reports. */
		readonly status: boolean;
		readonly help: boolean;
		readonly version: boolean;
		readonly updateProd?: boolean;
		readonly updateDev?: boolean;
	};
	readonly errors: readonly string[];
}

export function parseArgv(argv: readonly string[]): ParsedArgs {
	const errors: string[] = [];
	const seen = new Set<Flag>();
	let command: Command | undefined;
	let shell: string | undefined;
	let taskVersion: number | undefined;
	let env: string | undefined;
	let config: string | undefined;
	let timeout: number | undefined;
	let requestTimeout: number | undefined;
	let uploadTimeout: number | undefined;
	let testGroup: string | undefined;
	let proxy: string | undefined;
	let dryRun = false;
	let allowCustomHosts = false;
	let interactive = false;
	let yes = false;
	let verbose = false;
	let quiet = false;
	let json = false;
	let noColor = false;
	let status = false;
	let help = false;
	let version = false;
	let updateProd: boolean | undefined;
	let updateDev: boolean | undefined;
	let appId: number | undefined;
	let staticPath: string | undefined;
	let endpoints: EndpointPlatform[] | undefined;
	let format: InitFormat | undefined;

	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i] ?? "";
		if (!arg.startsWith("-")) {
			if (command === undefined) {
				if (!COMMANDS.includes(arg as Command)) {
					errors.push(
						`Unknown command "${arg}" — expected one of: ${COMMANDS.join(", ")}`,
					);
				} else {
					command = arg as Command;
					if (command === "completions") {
						const next = argv[i + 1];
						if (next !== undefined && !next.startsWith("-")) {
							shell = next;
							i += 1;
						}
					}
				}
			} else if (command === "wait" && taskVersion === undefined) {
				const value = Number(arg);
				if (!Number.isSafeInteger(value) || value < 1 || String(value) !== arg) {
					errors.push("wait expects a positive hosting task version");
				} else {
					taskVersion = value;
				}
			} else {
				errors.push(`Unexpected positional argument "${arg}"`);
			}
			continue;
		}

		let flag = arg;
		let inlineValue: string | undefined;
		const eq = arg.indexOf("=");
		if (eq !== -1) {
			flag = arg.slice(0, eq);
			inlineValue = arg.slice(eq + 1);
		}
		const definition = FLAGS_BY_TOKEN.get(flag);
		if (definition === undefined) {
			errors.push(`Unknown flag "${flag}" — run with --help to see available options`);
			continue;
		}
		seen.add(definition);
		const resolved = definition.name;

		if (definition.value !== undefined) {
			const value = inlineValue ?? argv[i + 1];
			// Empty counts as missing: `--config=` silently falling back to
			// discovery would deploy from a config the user never pointed at.
			if (value === undefined || value === "" || value.startsWith("-")) {
				errors.push(`Flag ${resolved} requires a value`);
				continue;
			}
			if (inlineValue === undefined) {
				i += 1;
			}
			switch (resolved) {
				case "--env":
					env = value;
					break;
				case "--config":
					config = value;
					break;
				case "--test-group":
					testGroup = value;
					break;
				case "--proxy":
					proxy = value;
					break;
				case "--static-path":
					staticPath = value;
					break;
				case "--format": {
					const selected = INIT_FORMATS.find(format => format === value);
					if (selected === undefined) {
						errors.push(
							`--format expects ${INIT_FORMATS.join(" or ")}, got ${JSON.stringify(value)}`,
						);
					} else {
						format = selected;
					}
					break;
				}
				case "--app-id": {
					const parsed = Number.parseInt(value, 10);
					// Round-trip like --timeout: "--app-id 1e3" must fail
					// instead of quietly becoming app 1.
					if (
						!Number.isSafeInteger(parsed) ||
						parsed < 1 ||
						String(parsed) !== value.trim()
					) {
						errors.push(
							`--app-id expects a positive integer, got ${JSON.stringify(value)}`,
						);
					} else {
						appId = parsed;
					}
					break;
				}
				case "--endpoints": {
					const isPlatform = (part: string): part is EndpointPlatform =>
						(ENDPOINT_PLATFORMS as readonly string[]).includes(part);
					const platforms = value
						.split(",")
						.map(part => part.trim())
						.filter(part => part !== "");
					const known = platforms.filter(isPlatform);
					if (known.length !== platforms.length || known.length === 0) {
						errors.push(
							`--endpoints expects a comma-separated list of platforms (${ENDPOINT_PLATFORMS.join(", ")}), got ${JSON.stringify(value)}`,
						);
					} else {
						endpoints = [...new Set(known)];
					}
					break;
				}
				case "--timeout":
				case "--request-timeout":
				case "--upload-timeout": {
					const parsed = Number.parseInt(value, 10);
					// Round-trip: "--timeout 1e3" must fail instead of
					// truncating to a 1-second deadline.
					if (
						!Number.isInteger(parsed) ||
						parsed < 1 ||
						parsed > MAX_QUEUE_TIMEOUT_SEC ||
						String(parsed) !== value.trim()
					) {
						errors.push(
							`${resolved} expects an integer from 1 to ${MAX_QUEUE_TIMEOUT_SEC} seconds, got ${JSON.stringify(value)}`,
						);
					} else if (resolved === "--request-timeout") {
						requestTimeout = parsed;
					} else if (resolved === "--upload-timeout") {
						uploadTimeout = parsed;
					} else {
						timeout = parsed;
					}
					break;
				}
				default:
					errors.push(`Flag ${resolved} is not supported`);
			}
			continue;
		}

		if (inlineValue !== undefined) {
			const update = resolved.replace(/^--no-/, "--");
			const hint =
				update === "--update-prod" || update === "--update-dev"
					? `; use ${update} or --no-${update.slice(2)}`
					: "";
			errors.push(`Flag ${resolved} does not take a value${hint}`);
			continue;
		}
		switch (resolved) {
			case "--allow-custom-hosts":
				allowCustomHosts = true;
				break;
			case "--dry-run":
				dryRun = true;
				break;
			case "--interactive":
				interactive = true;
				break;
			case "--yes":
				yes = true;
				break;
			case "--verbose":
				verbose = true;
				break;
			case "--quiet":
				quiet = true;
				break;
			case "--json":
				json = true;
				break;
			case "--no-color":
				noColor = true;
				break;
			case "--status":
				status = true;
				break;
			case "--help":
				help = true;
				break;
			case "--version":
				version = true;
				break;
			case "--update-prod":
				updateProd = true;
				break;
			case "--no-update-prod":
				updateProd = false;
				break;
			case "--update-dev":
				updateDev = true;
				break;
			case "--no-update-dev":
				updateDev = false;
				break;
			default:
				errors.push(`Flag ${resolved} is not supported`);
		}
	}

	const selected = command ?? "deploy";
	if (
		selected === "wait" &&
		taskVersion === undefined &&
		!help &&
		!version &&
		errors.length === 0
	) {
		errors.push("wait requires a hosting task version: vkma-deploy wait <version>");
	}
	for (const flag of seen) {
		if (!flag.commands.includes(selected)) {
			const hint =
				flag.commands.length === 1 ? ` (only supported by ${flag.commands[0]})` : "";
			errors.push(`${flag.name} is not supported by ${selected}${hint}`);
		}
	}

	return {
		command: selected,
		explicitCommand: command,
		shell,
		taskVersion,
		values: {
			env,
			config,
			timeout,
			requestTimeout,
			uploadTimeout,
			testGroup,
			proxy,
			appId,
			staticPath,
			endpoints,
			format,
		},
		booleans: {
			allowCustomHosts,
			dryRun,
			interactive,
			yes,
			verbose,
			quiet,
			json,
			noColor,
			status,
			help,
			version,
			updateProd,
			updateDev,
		},
		errors,
	};
}
