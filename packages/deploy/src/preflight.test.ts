import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { CONFIG_DEFAULTS, type ResolvedConfig } from "./config/schema.ts";
import { DeployError } from "./errors.ts";
import { endpointFilePath, preflight } from "./preflight.ts";
import { makeTempDir } from "./test-utils.ts";

let root: string;

beforeEach(async () => {
	root = await makeTempDir("vkma-preflight-");
});

afterEach(async () => {
	await fs.rm(root, { recursive: true, force: true });
});

function makeConfig(overrides: Partial<ResolvedConfig>): ResolvedConfig {
	return {
		appId: 1,
		staticPath: "./build",
		endpoints: { mobile: "index.html", mvk: "index.html", web: "index.html" },
		environment: "both",
		updateProd: true,
		updateDev: true,
		apiHost: CONFIG_DEFAULTS.apiHost,
		oauthHost: CONFIG_DEFAULTS.oauthHost,
		apiVersion: CONFIG_DEFAULTS.apiVersion,
		oauthClientId: CONFIG_DEFAULTS.oauthClientId,
		queueTimeoutSec: CONFIG_DEFAULTS.queueTimeoutSec,
		...overrides,
	};
}

async function makeBuildDir(): Promise<void> {
	await fs.mkdir(path.join(root, "build"), { recursive: true });
	await fs.writeFile(path.join(root, "build", "index.html"), "ok");
	await fs.writeFile(path.join(root, "build", "mobile.html"), "ok");
}

describe("endpointFilePath", () => {
	it.each([
		["index.html", "index.html"],
		["/index.html?v=9#top", "index.html"],
		["pages/my file.html", "pages/my file.html"],
		["pages\\index.html", "pages/index.html"],
		["/pages/my%20file.html?v=9#top", "pages/my file.html"],
		["/pages/%D1%82%D0%B5%D1%81%D1%82.html", "pages/тест.html"],
		["pages/../index.html", "index.html"],
	])("resolves %s to the local file %s", (endpoint, file) => {
		expect(endpointFilePath("/build", endpoint)).toBe(path.join("/build", file));
	});

	it.each([
		"//example.com/index.html",
		"https://example.com/index.html",
		"../index.html",
		"/%2e%2e/index.html",
		"pages%2Findex.html",
		"pages%5Cindex.html",
		"index%zz.html",
		"/pages/",
	])("rejects an invalid file path (%s)", endpoint => {
		expect(() => endpointFilePath("/build", endpoint)).toThrow(
			expect.objectContaining({ code: "E_BAD_ENDPOINT_PATH" }),
		);
	});
});

describe("preflight", () => {
	it("passes with a valid static directory and endpoint files", async () => {
		await makeBuildDir();
		const result = await preflight(makeConfig({}), root);
		expect(result.staticPath).toBe(path.join(root, "build"));
		expect(result.endpointFiles.map(entry => entry.platform).toSorted()).toEqual([
			"mobile",
			"mvk",
			"web",
		]);
	});

	it("fails with an actionable error when staticPath is missing (upstream zipped ./undefined)", async () => {
		const error = await preflight(makeConfig({ staticPath: "./nope" }), root).catch(
			(e: unknown) => e,
		);
		expect(error).toBeInstanceOf(DeployError);
		expect((error as DeployError).code).toBe("E_NO_STATIC_PATH");
		expect((error as DeployError).message).toContain("./undefined");
	});

	it("fails when staticPath is a file, not a directory", async () => {
		await fs.writeFile(path.join(root, "file.txt"), "x");
		await expect(preflight(makeConfig({ staticPath: "./file.txt" }), root)).rejects.toSatisfy(
			(error: unknown) => (error as DeployError).code === "E_NO_STATIC_PATH",
		);
	});

	it("names the platform and endpoint when an endpoint file is missing", async () => {
		await makeBuildDir();
		await fs.rm(path.join(root, "build", "mobile.html"));
		const config = makeConfig({
			endpoints: { mobile: "mobile.html", mvk: "index.html", web: "index.html" },
		});
		await expect(preflight(config, root)).rejects.toThrow(/"mobile".*mobile\.html/);
	});

	it("strips query strings when checking endpoint files (upstream semantics)", async () => {
		await makeBuildDir();
		const config = makeConfig({
			endpoints: { mobile: "index.html?cache=1", mvk: "index.html", web: "index.html" },
		});
		await expect(preflight(config, root)).resolves.toBeDefined();
	});

	it("skips endpoint checks for unconfigured platforms (upstream parity)", async () => {
		// No index.html at all. Upstream deployed this fine when only
		// `endpoints: { web: "custom.html" }` was configured.
		await fs.mkdir(path.join(root, "build"), { recursive: true });
		await fs.writeFile(path.join(root, "build", "custom.html"), "ok");
		const result = await preflight(makeConfig({ endpoints: { web: "custom.html" } }), root);
		expect(result.endpointFiles).toEqual([
			{
				platform: "web",
				endpoint: "custom.html",
				file: path.join(root, "build", "custom.html"),
			},
		]);
	});

	it("passes with no endpoints configured at all (server defaults)", async () => {
		await makeBuildDir();
		const result = await preflight(makeConfig({ endpoints: {} }), root);
		expect(result.endpointFiles).toEqual([]);
	});

	it("resolves the prebuilt bundle path instead of checking a build directory", async () => {
		await fs.writeFile(path.join(root, "b.zip"), "zip");
		const result = await preflight(
			makeConfig({ staticPath: undefined, bundle: "./b.zip" }),
			root,
		);
		expect(result.bundlePath).toBe(path.join(root, "b.zip"));
		expect(result.endpointFiles).toEqual([]);
	});

	it("fails when the bundle file is missing", async () => {
		await expect(
			preflight(makeConfig({ staticPath: undefined, bundle: "./missing.zip" }), root),
		).rejects.toSatisfy((error: unknown) => (error as DeployError).code === "E_NO_BUNDLE");
	});
});
