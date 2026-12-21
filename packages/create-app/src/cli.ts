#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import * as p from "@clack/prompts";
import { ArgsError, parseArgs } from "./args.ts";
import {
	detectPackageManager,
	installCommand,
	isPackageManager,
	runCommand,
	type PackageManager,
} from "./pm.ts";
import { DEFAULT_PRESET_ID, getPreset, PRESETS } from "./presets.ts";
import { scaffoldProject } from "./scaffold.ts";

/**
 * The version of the package this CLI is installed from, read where it
 * runs. A static JSON import would hand tsdown something to freeze into
 * `dist/package.js` at build time, and a build from before a version bump
 * then reports the previous release (`built-version.test.ts`).
 */
const { version: VERSION } = createRequire(import.meta.url)("../package.json") as {
	version: string;
};

const USAGE = `Usage: npm create @vkma.dev/app [path] [flags]

Presets: ${PRESETS.map(preset => preset.id).join(", ")}

Flags:
  --preset <id>   Preset to scaffold (default: ${DEFAULT_PRESET_ID})
  --pm <id>       Package manager: npm | pnpm | yarn | bun (detected from the
                  invoking command by default)
  --no-install    Skip installing dependencies
  --no-git        Skip git init
  --mcp           Add VK Dev MCP to .mcp.json, plus VKUI MCP for vkui and router
  --skills        Link bundled @vkma.dev skills for Codex and OpenCode after install
  -V, --version   Print the version
  -h, --help      Print this help`;

async function main(): Promise<number> {
	let args;
	try {
		args = parseArgs(process.argv.slice(2));
	} catch (error) {
		const message = error instanceof ArgsError ? error.message : String(error);
		console.error(`${message}\n\n${USAGE}`);
		return 1;
	}

	if (args.help) {
		console.log(USAGE);
		return 0;
	}
	// Before clack draws anything: `--version` is a plain line on stdout.
	if (args.version) {
		console.log(VERSION);
		return 0;
	}

	const interactive = process.stdout.isTTY ?? false;
	p.intro("vkma · create a VK Mini App or game");

	// --- target directory -------------------------------------------------
	let targetRaw: string | null = args.targetDir;
	if (targetRaw === null && interactive) {
		const answer = await p.text({
			message: "Where should the app be created?",
			placeholder: ". (current directory)",
			defaultValue: ".",
		});
		if (p.isCancel(answer)) {
			return cancel();
		}
		targetRaw = answer;
	}
	const targetDir = resolve(process.cwd(), targetRaw ?? ".");

	if (existsSync(targetDir) && !(await isEmptyDir(targetDir))) {
		const proceed = interactive
			? await p.confirm({
					message: `Target directory is not empty (${targetDir}). Continue anyway?`,
					initialValue: true,
				})
			: false;
		if (p.isCancel(proceed)) {
			return cancel();
		}
		if (!proceed) {
			p.cancel("Target directory is not empty — nothing was written.");
			return 1;
		}
	}

	// --- preset ------------------------------------------------------------
	let preset = args.preset !== undefined ? getPreset(args.preset) : undefined;
	if (args.preset !== undefined && preset === undefined) {
		p.log.error(
			`Unknown preset "${args.preset}". Available: ${PRESETS.map(pr => pr.id).join(", ")}`,
		);
		return 1;
	}
	if (preset === undefined) {
		if (!interactive) {
			p.log.error(
				`Non-interactive run needs --preset (${PRESETS.map(pr => pr.id).join(", ")}).`,
			);
			return 1;
		}
		const answer = await p.select({
			message: "Pick a preset",
			initialValue: DEFAULT_PRESET_ID,
			options: PRESETS.map(pr => ({
				value: pr.id,
				label: pr.title,
				hint: pr.description,
			})),
		});
		if (p.isCancel(answer)) {
			return cancel();
		}
		preset = getPreset(answer);
		if (preset === undefined) {
			return cancel();
		}
	}

	// --- package manager ---------------------------------------------------
	let pm = args.pm !== undefined && isPackageManager(args.pm) ? args.pm : undefined;
	if (args.pm !== undefined && pm === undefined) {
		p.log.error(`Unknown package manager "${args.pm}". Available: npm, pnpm, yarn, bun.`);
		return 1;
	}
	if (pm === undefined) {
		pm = detectPackageManager(process.env["npm_config_user_agent"]) ?? undefined;
	}
	if (pm === undefined) {
		if (!interactive) {
			p.log.error("Could not detect a package manager — pass --pm <npm|pnpm|yarn|bun>.");
			return 1;
		}
		const answer = await p.select<PackageManager>({
			message: "Package manager",
			initialValue: "pnpm",
			options: [
				{ value: "pnpm", label: "pnpm", hint: "recommended" },
				{ value: "npm", label: "npm" },
				{ value: "yarn", label: "yarn" },
				{ value: "bun", label: "bun" },
			],
		});
		if (p.isCancel(answer)) {
			return cancel();
		}
		pm = answer;
	}

	let mcp = args.mcp;
	if (interactive && !mcp) {
		const answer = await p.confirm({
			message:
				preset.stack === "vkui"
					? "Add VK Dev and VKUI MCP servers to .mcp.json?"
					: "Add VK Dev MCP to .mcp.json?",
			initialValue: true,
		});
		if (p.isCancel(answer)) {
			return cancel();
		}
		mcp = answer;
	}

	// --- scaffold ------------------------------------------------------------
	const s = p.spinner();
	s.start(`Scaffolding preset "${preset.title}"…`);
	let result;
	try {
		result = await scaffoldProject(targetDir, preset, { mcp });
	} catch (error) {
		s.stop("Scaffolding failed");
		p.log.error(error instanceof Error ? error.message : String(error));
		return 1;
	}
	s.stop(`Scaffolded into ${targetDir}`);
	if (result.mcpConfig === "written") {
		p.log.info("VK Dev MCP: sign in with VK ID via your agent. https://vkma.dev/mcp/");
	} else if (result.mcpConfig === "existing") {
		p.log.warn("Kept the existing .mcp.json.");
	}

	// --- install ------------------------------------------------------------
	let installed = false;
	if (args.install) {
		let doInstall = true;
		if (interactive) {
			const answer = await p.confirm({
				message: "Install dependencies?",
				initialValue: true,
			});
			if (p.isCancel(answer)) {
				return cancel();
			}
			doInstall = answer;
		}
		if (doInstall) {
			const { command, args: installArgs } = installCommand(pm);
			p.log.step(`Running ${command} ${installArgs.join(" ")}…`);
			const install = spawnSync(command, installArgs, { cwd: targetDir, stdio: "inherit" });
			installed = install.status === 0;
			if (!installed) {
				p.log.warn(`Install failed — run \`${command} install\` inside the project later.`);
			}
		}
	}

	// Only offer skills shipped by the versions actually installed for this preset.
	let syncLater = args.skills && !installed;
	if (installed && (interactive || args.skills)) {
		const sources = result.vkmaPackages.filter(name =>
			existsSync(resolve(targetDir, "node_modules", name, "skills")),
		);
		if (sources.length === 0) {
			if (args.skills) {
				p.log.info("No bundled skills found in the installed @vkma.dev packages.");
			}
		} else {
			const sync =
				args.skills ||
				(await p.confirm({
					message: `Link skills from ${sources.join(", ")} for Codex and OpenCode?`,
					initialValue: true,
				}));
			if (p.isCancel(sync)) {
				return cancel();
			}
			if (sync) {
				syncLater = !syncSkills(pm, targetDir);
			}
		}
	}

	// --- git -----------------------------------------------------------------
	if (args.git && !existsSync(resolve(targetDir, ".git"))) {
		let doInit = true;
		if (interactive) {
			const answer = await p.confirm({
				message: "Initialize a git repository?",
				initialValue: true,
			});
			if (p.isCancel(answer)) {
				return cancel();
			}
			doInit = answer;
		}
		if (doInit) {
			const result = spawnSync("git", ["init", "--quiet"], {
				cwd: targetDir,
				stdio: "ignore",
			});
			if (result.error !== undefined) {
				p.log.warn("git not found — skipped repository init.");
			}
		}
	}

	// --- next steps ------------------------------------------------------------
	const steps = [`cd ${targetDir}`];
	if (!installed) {
		steps.push(`${pm} install`);
	}
	if (syncLater) {
		steps.push(runCommand(pm, "skills:sync"));
	}
	steps.push(runCommand(pm, "dev"));
	p.log.message(`Next steps:
  ${steps.join("\n  ")}

Deploy: set your appId in vkma-deploy.config.ts, authorize once with
  npx vkma-deploy login
then deploy with ${runCommand(pm, "deploy")}

Tunnel: @vkma.dev/tunnel is wired in but off — enable it explicitly, either
  enabled: true on vkmaTunnel() in vite.config.ts
  or ${runCommand(pm, "tunnel")} in a second terminal while the dev server runs`);

	p.outro("Done — happy hacking!");
	return 0;
}

function syncSkills(pm: PackageManager, targetDir: string): boolean {
	const [major, minor] = process.versions.node.split(".");
	if (major === "22" && Number(minor) < 20) {
		p.log.warn("Skills CLI needs Node.js 22.20 or newer. Upgrade before syncing.");
		return false;
	}
	p.log.step(`Running ${runCommand(pm, "skills:sync")}…`);
	const sync = spawnSync(pm, ["run", "skills:sync"], { cwd: targetDir, stdio: "inherit" });
	if (sync.status !== 0) {
		p.log.warn("Skill sync failed. You can retry it in the project.");
		return false;
	}
	return true;
}

async function isEmptyDir(dir: string): Promise<boolean> {
	return (await readdir(dir)).length === 0;
}

function cancel(): number {
	p.cancel("Cancelled");
	return 1;
}

process.exit(await main());
