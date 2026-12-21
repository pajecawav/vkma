import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { DEFAULT_PRESET_ID, PRESETS } from "./presets.ts";

const TEMPLATES_DIR = resolve(join(dirnameOf(import.meta.url), "..", "templates"));

function dirnameOf(url: string): string {
	return fileURLToPath(new URL(".", url));
}

describe("preset registry", () => {
	it("ids are unique and include the default", () => {
		const ids = PRESETS.map(preset => preset.id);
		expect(new Set(ids).size).toBe(ids.length);
		expect(ids).toContain(DEFAULT_PRESET_ID);
		expect(ids).toContain("game");
	});

	it("every preset has its own source directory", () => {
		for (const preset of PRESETS) {
			expect(existsSync(join(TEMPLATES_DIR, preset.id, "src")), preset.id).toBe(true);
		}
	});
});

interface Fragment {
	dependencies?: Record<string, string>;
	devDependencies?: Record<string, string>;
	scripts?: Record<string, string>;
}

describe("template package.json fragments", () => {
	it("every dependency is an EXACT pin (Renovate bumps, carets are added at scaffold time)", async () => {
		for (const dir of await readdir(TEMPLATES_DIR)) {
			const path = join(TEMPLATES_DIR, dir, "package.json");
			if (!existsSync(path)) {
				continue;
			}
			const fragment = JSON.parse(await readFile(path, "utf8")) as Fragment;
			const versions = {
				...fragment.dependencies,
				...fragment.devDependencies,
			};
			for (const [name, version] of Object.entries(versions)) {
				// workspace: and catalog: never appear in shipped templates
				expect(version, `${dir}:${name}`).toMatch(/^\d+\.\d+\.\d+/);
			}
		}
	});
});
