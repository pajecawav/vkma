import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { getPreset, PRESETS } from "./presets.ts";
import { scaffoldProject, toPackageName } from "./scaffold.ts";

const root = await mkdtemp(join(tmpdir(), "vkma-create-app-test-"));

afterAll(async () => {
	await rm(root, { recursive: true, force: true });
});

async function walkFiles(dir: string): Promise<string[]> {
	const files: string[] = [];
	for (const entry of await readdir(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...(await walkFiles(path)));
		} else {
			files.push(path);
		}
	}
	return files;
}

interface GeneratedPackageJson {
	name: string;
	private: boolean;
	version: string;
	engines: { node: string };
	scripts: Record<string, string>;
	dependencies: Record<string, string>;
	devDependencies: Record<string, string>;
}

describe("scaffoldProject", () => {
	it("scaffolds every preset with merged deps, carets and no leftover tokens", async () => {
		for (const preset of PRESETS) {
			const target = join(root, `my cool app ${preset.id}`);
			const result = await scaffoldProject(target, preset);

			expect(result.appName).toBe(`my-cool-app-${preset.id}`);
			expect(existsSync(join(result.targetDir, ".mcp.json"))).toBe(false);
			const instructions = await readFile(join(result.targetDir, "AGENTS.md"), "utf8");
			expect(instructions).toContain("https://vkma.dev/llms.txt");
			expect(instructions).toContain("https://dev.vk.ru/ru/mini-apps/getting-started");
			expect(instructions).toContain("https://dev.vk.ru/ru/games/getting-started");
			expect(instructions).toContain(
				"node_modules/@vkma.dev/<package>/skills/<name>/SKILL.md",
			);
			const expectedSkills: string[] = [];
			for (const name of result.vkmaPackages) {
				const pkg = name.slice("@vkma.dev/".length);
				const skills = new URL(`../../${pkg}/skills/`, import.meta.url);
				if (existsSync(skills)) {
					expectedSkills.push(...(await readdir(skills)));
				}
			}
			const listedSkills = Array.from(instructions.matchAll(/`(vkma-[\w-]+)`/g), m => m[1]);
			expect(new Set(listedSkills)).toEqual(new Set(expectedSkills));
			if (preset.id === "base" || preset.id === "game") {
				expect(instructions).not.toContain("node_modules/@vkontakte/vkui");
			} else {
				expect(instructions).toContain("node_modules/@vkontakte/vkui/docs/llms.txt");
				expect(instructions).toContain("https://vkui.io/<installed-version>/llms.txt");
			}

			// --- assembled package.json ---
			const pkg = JSON.parse(
				await readFile(join(result.targetDir, "package.json"), "utf8"),
			) as GeneratedPackageJson;
			expect(pkg.name).toBe(`my-cool-app-${preset.id}`);
			expect(pkg.private).toBe(true);
			expect(pkg.engines.node).toBe(">=22.18.0");
			expect(pkg.scripts["deploy"]).toBe("vkma-deploy");
			expect(pkg.scripts["tunnel"]).toBe("vkma-tunnel --port 5173");
			expect(pkg.scripts["skills:sync"]).toContain('--include "@vkma.dev/*"');
			expect(result.vkmaPackages).toContain("@vkma.dev/bridge");
			expect(result.vkmaPackages).toContain("@vkma.dev/devtools");
			expect(result.vkmaPackages.includes("@vkma.dev/router")).toBe(preset.id === "router");
			expect(result.vkmaPackages).not.toContain("@tanstack/react-router");

			// base stack present in every preset, caret-ranged
			for (const name of [
				"@vkma.dev/bridge",
				"@vkma.dev/devtools",
				"@vkma.dev/deploy",
				"@vkma.dev/tunnel",
				"vite",
				"typescript",
			]) {
				const version = pkg.dependencies[name] ?? pkg.devDependencies[name];
				expect(version, `${preset.id}:${name}`).toMatch(/^\^/);
			}

			// preset-specific deps
			if (preset.id === "game") {
				expect(Object.keys(pkg.dependencies)).toEqual(["@vkma.dev/bridge"]);
				expect(Object.keys(pkg.devDependencies).some(name => name.includes("react"))).toBe(
					false,
				);
				expect((await walkFiles(target)).some(file => file.endsWith(".tsx"))).toBe(false);
				expect(existsSync(join(target, "src/main.ts"))).toBe(true);
			} else {
				expect(pkg.dependencies["react"]).toMatch(/^\^/);
				expect(pkg.dependencies["react-dom"]).toMatch(/^\^/);
				expect(pkg.devDependencies["@vitejs/plugin-react"]).toMatch(/^\^/);
			}
			if (preset.id === "vkui" || preset.id === "router") {
				expect(pkg.dependencies["@vkontakte/vkui"]).toMatch(/^\^/);
			}
			if (preset.id === "router") {
				expect(pkg.dependencies["@vkma.dev/router"]).toMatch(/^\^/);
				expect(pkg.dependencies["@tanstack/react-router"]).toMatch(/^\^/);
			}
			if (preset.id === "base") {
				expect(pkg.dependencies["@vkontakte/vkui"]).toBeUndefined();
			}

			// --- common files ---
			for (const file of [
				"index.html",
				"vite.config.ts",
				"tsconfig.json",
				"vkma-deploy.config.ts",
				".gitignore",
				"README.md",
			]) {
				expect(existsSync(join(result.targetDir, file)), `${preset.id}:${file}`).toBe(true);
			}

			// --- tokens substituted ---
			for (const file of await walkFiles(result.targetDir)) {
				const source = await readFile(file, "utf8");
				// (bare `{{` appears legitimately in JSX style objects)
				for (const token of [
					"{{appName}}",
					"{{appTitle}}",
					"{{presetTitle}}",
					"{{presetId}}",
				]) {
					expect(source.includes(token), `${file}: ${token}`).toBe(false);
				}
			}

			// --- index.html title ---
			const html = await readFile(join(result.targetDir, "index.html"), "utf8");
			expect(html).toContain(`<title>my cool app ${preset.id}</title>`);

			// --- the tunnel ships wired in, but switched off: opting in is a
			// deliberate edit, never a scaffold side effect ---
			const viteConfig = await readFile(join(result.targetDir, "vite.config.ts"), "utf8");
			expect(viteConfig).toContain("vkmaDevtools({ mcp: false })");
			expect(viteConfig, `${preset.id}:tunnel import`).toContain(
				`from "@vkma.dev/tunnel/vite"`,
			);
			expect(viteConfig, `${preset.id}:tunnel disabled`).toMatch(
				/vkmaTunnel\(\{\s*enabled:\s*false,?\s*\}\)/,
			);

			// --- preset source shape ---
			if (preset.id === "router") {
				expect(existsSync(join(result.targetDir, "src/app.tsx"))).toBe(true);
				expect(existsSync(join(result.targetDir, "src/shell.tsx"))).toBe(true);
				expect(existsSync(join(result.targetDir, "src/App.tsx"))).toBe(false);
			}
			if (preset.id === "vkui") {
				const app = await readFile(join(result.targetDir, "src/App.tsx"), "utf8");
				expect(app).toContain("Epic");
			}
			// the base demo stylesheet survives only in the base preset
			expect(existsSync(join(result.targetDir, "src/App.css"))).toBe(preset.id === "base");
		}
	});

	it.each(PRESETS)("writes the opted-in MCP config for $id", async preset => {
		const target = join(root, `mcp-${preset.id}`);
		const result = await scaffoldProject(target, preset, { mcp: true });
		expect(result.mcpConfig).toBe("written");

		const { mcpServers } = JSON.parse(await readFile(join(target, ".mcp.json"), "utf8")) as {
			mcpServers: Record<string, unknown>;
		};
		expect(mcpServers["vk-dev-mcp"]).toEqual({
			type: "stdio",
			command: "npx",
			args: ["-y", "@vkontakte/dev-mcp@latest", "serve"],
		});
		expect(mcpServers).not.toHaveProperty("vkma");
		if (preset.id === "base" || preset.id === "game") {
			expect(Object.keys(mcpServers)).toEqual(["vk-dev-mcp"]);
			return;
		}

		const pkg = JSON.parse(
			await readFile(join(target, "package.json"), "utf8"),
		) as GeneratedPackageJson;
		const vkuiVersion = pkg.dependencies["@vkontakte/vkui"]?.replace(/^[~^]/, "");
		expect(mcpServers["vkui"]).toEqual({
			type: "stdio",
			command: "npx",
			args: ["-y", expect.stringMatching(/^@vkontakte\/vkui-mcp@\d+\.\d+\.\d+$/)],
			env: { VKUI_VERSION: vkuiVersion },
		});
	});

	it("preserves existing MCP and agent files even if they contain template tokens", async () => {
		const target = join(root, "existing-mcp");
		await mkdir(target);
		const path = join(target, ".mcp.json");
		const instructionsPath = join(target, "AGENTS.md");
		const existing = '{"mcpServers":{"custom":{"command":"{{appName}}"}}}\n';
		const instructions = "# Project instructions for {{appName}}\n";
		await writeFile(path, existing);
		await writeFile(instructionsPath, instructions);
		const skill = join(target, ".agents", "skills", "custom");
		await mkdir(skill, { recursive: true });
		await writeFile(join(skill, "SKILL.md"), instructions);

		const result = await scaffoldProject(target, getPreset("vkui")!, { mcp: true });

		expect(result.mcpConfig).toBe("existing");
		expect(await readFile(path, "utf8")).toBe(existing);
		expect(await readFile(instructionsPath, "utf8")).toBe(instructions);
		expect(await readFile(join(skill, "SKILL.md"), "utf8")).toBe(instructions);
	});

	it("uses the VKUI entry point with its config provider", async () => {
		const preset = getPreset("vkui")!;
		const target = join(root, "override-check");
		await scaffoldProject(target, preset);
		const main = await readFile(join(target, "src/main.tsx"), "utf8");
		expect(main).toContain("ConfigProvider");
	});
});

describe("toPackageName", () => {
	it("sanitizes directory names", () => {
		expect(toPackageName("My Cool App")).toBe("my-cool-app");
		expect(toPackageName("Привет")).toBe("vk-mini-app");
		expect(toPackageName("--app--")).toBe("app");
	});
});
