import { existsSync } from "node:fs";
import { cp, mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Preset } from "./presets.ts";

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const TEMPLATES_DIR = join(PACKAGE_ROOT, "templates");
const MCP_CONFIG = ".mcp.json";
const PROJECT_INSTRUCTIONS = "AGENTS.md";

/** File extensions that go through {{token}} substitution. */
const TEXT_EXTENSIONS = new Set([".css", ".html", ".json", ".md", ".ts", ".tsx", ".txt"]);

interface PackageJsonFragment {
	name?: string;
	scripts?: Record<string, string>;
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
}

export interface ScaffoldResult {
	/** Absolute path of the created project. */
	targetDir: string;
	/** Sanitized npm package name derived from the directory name. */
	appName: string;
	/** Human-readable project title (the raw directory name). */
	appTitle: string;
	mcpConfig: "written" | "existing" | undefined;
	vkmaPackages: string[];
}

/** Directory name → npm package name (lowercase, scoped-safe characters only). */
export function toPackageName(dirName: string): string {
	const name = dirName
		.toLowerCase()
		.replace(/[^a-z0-9._-]+/g, "-")
		.replace(/^[-._]+/g, "")
		.replace(/[-._]+$/g, "");
	return name.length > 0 ? name : "vk-mini-app";
}

/** Pinned `1.2.3` → `^1.2.3`; already-ranged values pass through untouched. */
function toCaretRange(version: string): string {
	return version.startsWith("^") || version.startsWith("~") ? version : `^${version}`;
}

/** Compose shared tooling, optional React setup and one demo, then substitute tokens. */
export async function scaffoldProject(
	targetDir: string,
	preset: Preset,
	{ mcp = false }: { mcp?: boolean } = {},
): Promise<ScaffoldResult> {
	const absolute = resolve(process.cwd(), targetDir);
	const dirName = dirname(absolute) === absolute ? absolute : basenameOf(absolute);
	const appName = toPackageName(dirName);
	const appTitle = dirName;

	const layers =
		preset.stack === "vanilla" ? ["common", preset.id] : ["common", "react", preset.id];
	const scripts: Record<string, string> = {};
	const dependencies: Record<string, string> = {};
	const devDependencies: Record<string, string> = {};
	await mkdir(absolute, { recursive: true });
	for (const layer of layers) {
		const dir = join(TEMPLATES_DIR, layer);
		await copyTemplate(dir, absolute);
		const path = join(dir, "package.json");
		if (existsSync(path)) {
			const fragment = await readFragment(path);
			Object.assign(scripts, fragment.scripts);
			Object.assign(dependencies, fragment.dependencies);
			Object.assign(devDependencies, fragment.devDependencies);
		}
	}
	await restoreDotfiles(absolute);

	const vkuiVersion = dependencies["@vkontakte/vkui"];
	const packageJson = {
		name: appName,
		private: true,
		version: "0.0.0",
		type: "module",
		engines: { node: ">=22.18.0" },
		scripts,
		dependencies: caretRanges(dependencies),
		devDependencies: caretRanges(devDependencies),
	};
	await writeFile(join(absolute, "package.json"), `${JSON.stringify(packageJson, null, "\t")}\n`);

	await substituteTokens(absolute, {
		appName,
		appTitle,
		presetId: preset.id,
		presetTitle: preset.title,
	});

	await writeProjectInstructions(absolute, dependencies);
	const mcpConfig = mcp ? await writeMcpConfig(absolute, vkuiVersion) : undefined;
	const vkmaPackages = Object.keys({ ...dependencies, ...devDependencies }).filter(name =>
		name.startsWith("@vkma.dev/"),
	);
	return { targetDir: absolute, appName, appTitle, mcpConfig, vkmaPackages };
}

async function writeProjectInstructions(
	targetDir: string,
	dependencies: Record<string, string>,
): Promise<void> {
	let contents = `# AGENTS.md

## Documentation

- **VK platform:** For registration, launch, or publishing, follow the guide for this project's platform: [VK Mini Apps — Getting started](https://dev.vk.ru/ru/mini-apps/getting-started) or [VK Games — Getting started](https://dev.vk.ru/ru/games/getting-started).
- **VK API and Bridge:** Use \`vk-dev-mcp\` when available to check method parameters, client support and permissions on dev.vk.ru.
- **Project stack:** Adapt VK examples to the installed \`@vkma.dev/*\` packages. For unregistered skills, read \`node_modules/@vkma.dev/<package>/skills/<name>/SKILL.md\`. If absent, check the installed types and the relevant guide in the [vkma.dev documentation index](https://vkma.dev/llms.txt).
- **Bridge:** Use \`vkma-bridge\` for initialization, launch parameters and calls, \`vkma-bridge-storage\` for progress and preferences, or \`vkma-bridge-events\` for subscriptions, tracing and custom events.
- **Debugging:** Use \`vkma-devtools\` for panel setup, clients and timeline issues, or \`vkma-devtools-mcp\` to connect an agent and inspect live traffic. Devtools MCP is opt-in. Execute calls the real bridge.
- **Phone testing:** Use \`vkma-tunnel\` for public HTTPS, Vite setup and checking the development URL inside VK.
- **Hosting:** Use \`vkma-deploy\` for local setup, migration and dry runs, or \`vkma-deploy-ci\` for release jobs, URL switches and queue recovery.
`;
	if (dependencies["@vkma.dev/router"]) {
		contents += `- **Navigation:** Use \`vkma-router\` for setup and tabs, \`vkma-router-panels\` for screens, data and links, \`vkma-router-overlays\` for modals and popouts, \`vkma-router-history\` for deep links, Back and swipes, or \`vkma-router-migration\` for upgrades. See the [router guide](https://vkma.dev/en/router/).
`;
	}
	if (dependencies["@vkma.dev/vkui-bridge"]) {
		contents += `- **Host settings:** Use \`vkma-vkui-bridge\` for the VKUI provider, theme, safe-area insets, adaptivity and hook migration.
`;
	}
	if (dependencies["@vkontakte/vkui"]) {
		contents += `- **VKUI:** Before using or changing VKUI components, read \`node_modules/@vkontakte/vkui/docs/llms.txt\` if present. Otherwise, check the installed version and use \`https://vkui.io/<installed-version>/llms.txt\`.
`;
	}
	await writeNewFile(join(targetDir, PROJECT_INSTRUCTIONS), contents);
}

function writeMcpConfig(targetDir: string, vkuiVersion?: string): Promise<"written" | "existing"> {
	const vkui =
		vkuiVersion === undefined
			? undefined
			: {
					type: "stdio",
					command: "npx",
					args: ["-y", "@vkontakte/vkui-mcp@1.1.0"],
					env: { VKUI_VERSION: vkuiVersion },
				};
	const config = {
		mcpServers: {
			"vk-dev-mcp": {
				type: "stdio",
				command: "npx",
				args: ["-y", "@vkontakte/dev-mcp@latest", "serve"],
			},
			vkui,
		},
	};
	return writeNewFile(join(targetDir, MCP_CONFIG), `${JSON.stringify(config, null, "\t")}\n`);
}

async function writeNewFile(path: string, contents: string): Promise<"written" | "existing"> {
	try {
		await writeFile(path, contents, { flag: "wx" });
		return "written";
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "EEXIST") {
			return "existing";
		}
		throw error;
	}
}

/**
 * npm pack never ships `.gitignore` files in a tarball, so the template's
 * gitignore travels under its dotless name and lands as the dotfile here.
 */
function restoreDotfiles(targetDir: string): Promise<void> {
	const gitignore = join(targetDir, "gitignore");
	if (!existsSync(gitignore)) {
		return Promise.resolve();
	}
	return rename(gitignore, join(targetDir, ".gitignore"));
}

/** Copy a template dir into the target, overlaying files; fragments are handled separately. */
async function copyTemplate(from: string, to: string): Promise<void> {
	await cp(from, to, {
		recursive: true,
		force: true,
		filter: source => basenameOf(source) !== "package.json",
	});
}

async function readFragment(path: string): Promise<PackageJsonFragment> {
	return JSON.parse(await readFile(path, "utf8")) as PackageJsonFragment;
}

function caretRanges(deps: Record<string, string>): Record<string, string> {
	return Object.fromEntries(
		Object.entries(deps).map(([name, version]) => [name, toCaretRange(version)]),
	);
}

async function substituteTokens(
	dir: string,
	tokens: { appName: string; appTitle: string; presetId: string; presetTitle: string },
): Promise<void> {
	const entries = await readdir(dir, { withFileTypes: true });
	for (const entry of entries) {
		// Existing config and instructions belong to the project.
		if (
			entry.name === MCP_CONFIG ||
			entry.name === PROJECT_INSTRUCTIONS ||
			entry.name === ".agents" ||
			entry.name === "skills-lock.json"
		) {
			continue;
		}
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			await substituteTokens(path, tokens);
			continue;
		}
		if (!TEXT_EXTENSIONS.has(extensionOf(entry.name))) {
			continue;
		}
		const source = await readFile(path, "utf8");
		const replaced = source
			.replaceAll("{{appName}}", tokens.appName)
			.replaceAll("{{appTitle}}", tokens.appTitle)
			.replaceAll("{{presetId}}", tokens.presetId)
			.replaceAll("{{presetTitle}}", tokens.presetTitle);
		if (replaced !== source) {
			await writeFile(path, replaced);
		}
	}
}

function extensionOf(name: string): string {
	const dot = name.lastIndexOf(".");
	return dot === -1 ? "" : name.slice(dot);
}

function basenameOf(path: string): string {
	const parts = path.split(/[\\/]/).filter(Boolean);
	return parts.at(-1) ?? path;
}
