import {
	DEFAULT_QUEUE_TIMEOUT_SEC,
	DEFAULT_REQUEST_TIMEOUT_SEC,
	DEFAULT_UPLOAD_TIMEOUT_SEC,
	MAX_QUEUE_TIMEOUT_SEC,
} from "../constants.ts";

export const COMMANDS = [
	"deploy",
	"wait",
	"init",
	"login",
	"logout",
	"config",
	"completions",
	"help",
	"version",
] as const;
export type Command = (typeof COMMANDS)[number];

export const INIT_FORMATS = ["ts", "json"] as const;
export type InitFormat = (typeof INIT_FORMATS)[number];

const deploy = ["deploy"] as const;
const deployConfig = ["deploy", "config"] as const;
const deployConfigInit = ["deploy", "config", "init"] as const;
const project = ["deploy", "wait", "login", "config"] as const;
const output = ["deploy", "wait", "init", "login", "logout", "config"] as const;

export interface Flag {
	readonly name: string;
	readonly alias?: string;
	readonly value?: string;
	readonly commands: readonly Command[];
	readonly description: string;
}

export const FLAGS: readonly Flag[] = [
	{
		name: "--env",
		value: "<dev|production|both>",
		commands: ["deploy", "wait", "config", "init"],
		description: "Target environment",
	},
	{
		name: "--config",
		value: "<path>",
		commands: project,
		description: "Explicit config file; skip discovery",
	},
	{
		name: "--timeout",
		value: "<sec>",
		commands: ["deploy", "wait", "config"],
		description: `Hosting queue deadline (default: ${DEFAULT_QUEUE_TIMEOUT_SEC}; max: ${MAX_QUEUE_TIMEOUT_SEC})`,
	},
	{
		name: "--request-timeout",
		value: "<sec>",
		commands: deployConfig,
		description: `Deadline for each pre-queue VK API phase (default: ${DEFAULT_REQUEST_TIMEOUT_SEC})`,
	},
	{
		name: "--upload-timeout",
		value: "<sec>",
		commands: deployConfig,
		description: `Deadline for bundle upload, including retries (default: ${DEFAULT_UPLOAD_TIMEOUT_SEC})`,
	},
	{
		name: "--test-group",
		value: "<name>",
		commands: deployConfig,
		description: "Deploy into a dev test group",
	},
	{
		name: "--proxy",
		value: "<url>",
		commands: project,
		description: "HTTP(S) proxy; overrides proxy environment variables and config",
	},
	{
		name: "--allow-custom-hosts",
		commands: ["deploy", "wait", "login", "init"],
		description: "Trust non-default HTTPS API/OAuth origins",
	},
	{
		name: "--app-id",
		value: "<id>",
		commands: ["init", "wait"],
		description: "App ID (overrides the configured ID for wait)",
	},
	{
		name: "--static-path",
		value: "<dir>",
		commands: ["init"],
		description: "Build directory (default: ./dist)",
	},
	{
		name: "--endpoints",
		value: "<mobile,mvk,web>",
		commands: ["init"],
		description: "Endpoint platforms (default: all three, each pointing to index.html)",
	},
	{
		name: "--format",
		value: `<${INIT_FORMATS.join("|")}>`,
		commands: ["init"],
		description: "Config format (default: ts; json needs no local package)",
	},
	{ name: "--update-prod", commands: deployConfigInit, description: "Switch production URLs" },
	{
		name: "--no-update-prod",
		commands: deployConfigInit,
		description: "Keep current production URLs",
	},
	{ name: "--update-dev", commands: deployConfigInit, description: "Switch dev URLs" },
	{ name: "--no-update-dev", commands: deployConfigInit, description: "Keep current dev URLs" },
	{
		name: "--dry-run",
		commands: deploy,
		description: "Validate and zip without making network requests",
	},
	{
		name: "--interactive",
		commands: ["deploy", "login"],
		description: "Fill missing values with prompts (TTY only)",
	},
	{
		name: "--yes",
		alias: "-y",
		commands: deployConfigInit,
		description: "Skip confirmations; explicit URL switches are still required in CI",
	},
	{ name: "--json", commands: output, description: "Machine-readable newline-delimited events" },
	{
		name: "--verbose",
		alias: "-v",
		commands: output,
		description: "Debug output, including redacted HTTP diagnostics",
	},
	{ name: "--quiet", alias: "-q", commands: output, description: "Errors only" },
	{ name: "--no-color", commands: output, description: "Disable colors (also honors NO_COLOR)" },
	{
		name: "--status",
		commands: ["deploy", "wait", "init", "login"],
		description: "Enable OSC 7501 terminal status reports",
	},
	{ name: "--help", alias: "-h", commands: COMMANDS, description: "Show help" },
	{ name: "--version", alias: "-V", commands: COMMANDS, description: "Print the version" },
];

export const FLAGS_BY_TOKEN: ReadonlyMap<string, Flag> = new Map(
	FLAGS.flatMap(flag =>
		flag.alias === undefined
			? [[flag.name, flag]]
			: [
					[flag.name, flag],
					[flag.alias, flag],
				],
	),
);

export function flagsFor(command: Command): readonly Flag[] {
	return FLAGS.filter(flag => flag.commands.includes(command));
}
