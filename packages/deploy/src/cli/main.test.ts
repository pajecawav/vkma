import fs from "node:fs/promises";
import path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import pkg from "../../package.json";
import { saveCredentials } from "../credentials/store.ts";
import {
	createFetchSpy,
	instantSleep,
	makeTempDir,
	route,
	type FetchSpy,
	type MockResponseSpec,
} from "../test-utils.ts";
import { completionScript } from "./completions.ts";
import { main } from "./main.ts";

let root: string;
let out: string[];
let err: string[];
const stdout = { write: (text: string) => out.push(text), isTTY: false };
const stderr = { write: (text: string) => err.push(text) };
const stdin = { isTTY: false };

beforeEach(async () => {
	root = await makeTempDir("vkma-cli-");
	out = [];
	err = [];
});

afterEach(async () => {
	await fs.rm(root, { recursive: true, force: true });
});

function env(extra: Record<string, string | undefined> = {}): Record<string, string | undefined> {
	return { HOME: path.join(root, "home"), PATH: process.env["PATH"], ...extra };
}

function makeProject(): Promise<void> {
	return fs
		.mkdir(path.join(root, "build"), { recursive: true })
		.then(() => fs.writeFile(path.join(root, "build", "index.html"), "ok"));
}

const APP_TITLE = "Тестовое мини-приложение";

/** What `apps.get` answers for app 42 when its title is known. */
function appTitle(title = APP_TITLE): MockResponseSpec {
	return { body: { response: { count: 1, items: [{ id: 42, type: "html5_game", title }] } } };
}

/**
 * Full successful deploy route: title lookup -> upload -> task -> queue ->
 * URL event. A run with a token opens with `apps.get` (the plan's app
 * name); listing it after the upload server on purpose — "apps.get" is a
 * prefix of "apps.getGoHostingUploadServer", so the matcher carries the
 * query "?" and must not shadow the real first hosting call.
 */
function deployRoute(): Parameters<typeof route>[0] {
	return [
		[
			"getGoHostingUploadServer",
			() => ({ body: { response: { upload_url: "https://upload.vk/t" } } }),
		],
		["apps.get?", () => appTitle()],
		["upload.vk/t", () => ({ body: { ticket: 1 } })],
		["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
		[
			"subscribeToHostingQueue",
			() => ({
				body: { response: { base_url: "https://q.vk/", key: "k", ts: 1, app_id: 1 } },
			}),
		],
		[
			"act=a_check",
			() => ({
				body: {
					ts: 2,
					events: [
						{
							data: {
								type: "success",
								code: 201,
								message: {
									is_production: true,
									urls: { iframe_secure_url: "https://app" },
								},
							},
						},
						{ data: { type: "success", code: 202, message: { environment: "1" } } },
					],
				},
			}),
		],
	];
}

/** URL of the run's upload-server call: the first hosting request after the title lookup. */
function uploadServerUrl(spy: FetchSpy): string {
	const call = spy.calls.find(entry => entry.url.includes("getGoHostingUploadServer"));
	if (call === undefined) {
		throw new Error("No getGoHostingUploadServer call was recorded");
	}
	return call.url;
}

/** True when the run looked the app title up (the plan's `name` line). */
function hasTitleLookup(spy: FetchSpy): boolean {
	return spy.calls.some(entry => entry.url.includes("method/apps.get?"));
}

describe("main()", () => {
	it.each(["pretty", "json"])("shows safe request details with --verbose (%s)", async mode => {
		const flags = mode === "json" ? ["--json"] : [];
		const requests = createFetchSpy(
			route([
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: {
								base_url:
									"https://queue4.vk.ru/private-ticket?sig=private-signature",
								key: "private-key",
								ts: 123,
								app_id: 42,
							},
						},
					}),
				],
				...deployRoute(),
			]),
		);
		const code = await main(
			["wait", "9", "--app-id", "42", "--env", "production", "--verbose", ...flags],
			{
				stdout,
				stderr,
				stdin,
				cwd: root,
				env: env({ VKMA_ACCESS_TOKEN: "private-token" }),
				fetchImpl: requests.fetchImpl,
			},
		);
		expect(code).toBe(0);
		const log = [...out, ...err].join("");
		expect(log).toContain(
			"GET https://api.vk.ru/method/apps.subscribeToHostingQueue?app_id=42&version=9",
		);
		expect(log).toContain(
			"GET https://queue4.vk.ru/***?act=a_check&key=***&ts=123&id=42&wait=5",
		);
		expect(log).not.toContain("private-");
		expect(requests.calls[1]?.url).toContain("key=private-key");
	});

	it("prints a recovery command on queue timeout and watches the same task without a build", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
			}),
		);
		const requests = createFetchSpy(route(deployRoute()));
		const options = {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "sample-token" }),
			cwd: root,
		};
		const code = await main(
			["--json", "--env", "production", "--no-update-prod", "--timeout", "1"],
			{
				...options,
				fetchImpl: (url, init) =>
					url.includes("act=a_check")
						? new Promise(() => {})
						: requests.fetchImpl(url, init),
			},
		);
		expect(code).toBe(2);
		const command = "vkma-deploy wait 9 --app-id 42 --env production";
		expect(out.map(line => JSON.parse(line))).toContainEqual(
			expect.objectContaining({
				event: "error",
				data: expect.objectContaining({
					code: "E_QUEUE_TIMEOUT",
					details: expect.objectContaining({
						command,
						appId: 42,
						version: 9,
						outcome: "unknown",
					}),
				}),
			}),
		);
		await fs.rm(path.join(root, "build", "index.html"));
		out.length = 0;
		requests.calls.length = 0;
		expect(
			await main([...command.split(" ").slice(1), "--json"], {
				...options,
				fetchImpl: requests.fetchImpl,
			}),
		).toBe(0);
		expect(requests.calls.map(call => call.url)).toEqual([
			expect.stringContaining("apps.subscribeToHostingQueue?app_id=42&version=9"),
			expect.stringContaining("act=a_check"),
		]);
		expect(out.map(line => JSON.parse(line))).toContainEqual(
			expect.objectContaining({
				event: "wait:complete",
				data: expect.objectContaining({ appId: 42, version: 9, environment: "production" }),
			}),
		);
	});

	it("wait reports a pending VK confirmation without submitting a code", async () => {
		const requests = createFetchSpy(
			route([
				[
					"act=a_check",
					() => ({ body: { ts: 2, events: [{ data: { type: "success", code: 205 } }] } }),
				],
				...deployRoute(),
			]),
		);
		const code = await main(["wait", "9", "--app-id", "42"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "sample-token" }),
			cwd: root,
			fetchImpl: requests.fetchImpl,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("requires a confirmation code");
		expect(requests.calls).toHaveLength(2);
	});

	it("prints help and exits 0", async () => {
		const code = await main(["--help"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(0);
		expect(out.join("")).toContain("vkma-deploy");
		expect(out.join("")).toContain("vk-hosting-config.json");
	});

	it("prints the package's own version", async () => {
		const code = await main(["--version"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(0);
		// Exactly what package.json says: the CLI reads it where it runs,
		// so a build from before a version bump cannot report the previous
		// release. `built-version.test.ts` holds the built CLI to the same.
		expect(out.join("")).toBe(`${pkg.version}\n`);
	});

	it("rejects unknown flags with exit 1", async () => {
		const code = await main(["--nope"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(1);
		expect(err.join("")).toContain("Unknown flag");
	});

	it("rejects a login dry run without contacting OAuth", async () => {
		const spy = createFetchSpy(() => ({ body: {} }));
		const code = await main(["login", "--dry-run"], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_APP_ID: "42" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("login --help");
		expect(spy.calls).toHaveLength(0);
	});

	it("shows only the applicable flags in command help", async () => {
		expect(
			await main(["init", "--help"], { stdout, stderr, stdin, env: env(), cwd: root }),
		).toBe(0);
		expect(out.join("")).toContain("--format <ts|json>");
		expect(out.join("")).not.toContain("--dry-run");
	});

	it("rejects an oversized timeout in a config before talking to VK", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				queueTimeoutSec: 2147484,
				updateProd: false,
				updateDev: false,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		expect(
			await main([], {
				stdout,
				stderr,
				stdin,
				env: env({ VKMA_ACCESS_TOKEN: "sample-token" }),
				cwd: root,
				fetchImpl: spy.fetchImpl,
			}),
		).toBe(1);
		expect(err.join("")).toContain("queueTimeoutSec");
		expect(spy.calls).toHaveLength(0);
	});

	it("rejects an attached boolean value before making any request", async () => {
		const spy = createFetchSpy(route(deployRoute()));
		const code = await main(["--update-prod=false"], {
			stdout,
			stderr,
			stdin,
			env: env(),
			cwd: root,
			fetchImpl: spy.fetchImpl,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("--no-update-prod");
		expect(spy.calls).toHaveLength(0);
	});

	it("requires an explicit opt-in before using a custom API origin", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				apiHost: "https://api.example/method/",
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const options = {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "dummy-token" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
		};
		const args = ["--update-prod", "--update-dev"];
		expect(await main(args, options)).toBe(1);
		expect(spy.calls).toHaveLength(0);
		expect(await main([...args, "--allow-custom-hosts"], options)).toBe(0);
		expect(spy.calls[0]?.url).toMatch(/^https:\/\/api\.example\//);
	});

	it("prints completion scripts", async () => {
		const code = await main(["completions", "bash"], {
			stdout,
			stderr,
			stdin,
			env: env(),
			cwd: root,
		});
		expect(code).toBe(0);
		expect(out.join("")).toContain("complete -F _vkma_deploy_completions vkma-deploy");
		expect(completionScript("fish")).toContain("complete -c vkma-deploy");
		expect(completionScript("zsh")).toContain("#compdef vkma-deploy");
	});

	it("validates the completions shell", async () => {
		const code = await main(["completions", "tcsh"], {
			stdout,
			stderr,
			stdin,
			env: env(),
			cwd: root,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("bash|zsh|fish");
	});

	it("config command prints the resolved config with redacted token", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				accessToken: "super-secret-token",
			}),
		);
		const code = await main(["config"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(0);
		const text = out.join("");
		expect(text).toContain("appId");
		expect(text).toContain("42");
		expect(text).not.toContain("super-secret-token");
		expect(text).toContain("***");
	});

	it("config --json emits parseable JSON", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 7, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const code = await main(["config", "--json"], {
			stdout,
			stderr,
			stdin,
			env: env(),
			cwd: root,
		});
		expect(code).toBe(0);
		const record = JSON.parse(out[0] ?? "{}") as { data: { config: { appId: number } } };
		expect(record.data.config.appId).toBe(7);
	});

	it("explains effective deploy settings without network or proxy activation", async () => {
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				accessToken: "sample-config-token",
				proxy: "http://config.example",
			}),
		);
		const spy = createFetchSpy(() => ({ body: {} }));
		const options = {
			stdout,
			stderr,
			stdin,
			cwd: root,
			env: env({
				MINI_APPS_ACCESS_TOKEN: "sample-env-token",
				HTTPS_PROXY: "http://env.example",
			}),
			fetchImpl: spy.fetchImpl,
			setGlobalProxyFromEnv: () => {
				throw new Error("config must not activate a proxy");
			},
		};
		const args = [
			"config",
			"--env",
			"production",
			"--no-update-prod",
			"--proxy",
			"http://demo:sample-password@flag.example",
		];
		expect(await main([...args, "--json"], options)).toBe(0);
		expect(JSON.parse(out.join(""))).toMatchObject({
			data: {
				config: { environment: "production" },
				effective: {
					configPath: path.join(root, "vkma-deploy.config.json"),
					paths: { staticPath: path.join(root, "build") },
					token: { source: "env", envVar: "MINI_APPS_ACCESS_TOKEN" },
					proxy: {
						source: "--proxy",
						origin: "http://flag.example",
						status: "configured",
					},
					urlSwitch: {
						production: { behavior: "explicit", value: false, source: "override" },
						dev: { behavior: "not-targeted" },
					},
				},
			},
		});
		expect(out.join("")).not.toMatch(/sample-(?:config-token|env-token|password)/);
		out.length = 0;
		expect(await main(args, options)).toBe(0);
		expect(out.join("")).toContain("Token: *** (MINI_APPS_ACCESS_TOKEN)");
		expect(out.join("")).toContain("URL switch: prod no (override) · dev not targeted");
		expect(spy.calls).toHaveLength(0);
	});

	it("--json stays ANSI-free even when stdout is a TTY", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 7, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const ttyOut: string[] = [];
		const code = await main(["config", "--json"], {
			stdout: { write: (text: string) => ttyOut.push(text), isTTY: true },
			stderr,
			stdin,
			env: env(),
			cwd: root,
		});
		expect(code).toBe(0);
		const text = ttyOut.join("");
		expect(text).not.toContain("\u001b");
		for (const line of text.trim().split("\n")) {
			if (line !== "") {
				expect(() => JSON.parse(line)).not.toThrow();
			}
		}
	});

	it("config command fails on invalid config with exit 1", async () => {
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: "x" }),
		);
		const code = await main(["config"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(1);
		expect(err.join("")).toContain("appId");
	});

	it("logout reports when nothing is stored", async () => {
		const code = await main(["logout"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(0);
		expect(out.join("")).toContain("No stored credentials");
	});

	it("logout warns when the upstream vault still holds a usable token", async () => {
		await saveCredentials({ accessToken: "ours-1234567890" }, env());
		const vault = path.join(
			root,
			"home",
			".config",
			"configstore",
			"@vkontakte",
			"vk-miniapps-deploy.json",
		);
		await fs.mkdir(path.dirname(vault), { recursive: true });
		await fs.writeFile(vault, JSON.stringify({ access_token: "theirs" }), "utf8");
		const code = await main(["logout"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(0);
		expect(out.join("")).toContain("Removed");
		// Warnings render on stderr.
		expect(err.join("")).toContain("upstream");
	});

	it("deploy --dry-run works without a token and emits no network", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(() => ({ body: {} }));
		const code = await main(["--dry-run"], {
			stdout,
			stderr,
			stdin,
			env: env(),
			cwd: root,
			fetchImpl: spy.fetchImpl,
		});
		expect(code).toBe(0);
		expect(spy.calls.length).toBe(0);
		expect(out.join("")).toContain("Dry run");
		// Offline by contract: no lookup either, so the plan carries no name.
		expect(out.join("")).not.toContain("name:");
	});

	it("deploy runs end-to-end through the mocked API and exits 0", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(
			route([
				[
					"getGoHostingUploadServer",
					() => ({ body: { response: { upload_url: "https://upload.vk/t" } } }),
				],
				["apps.get?", () => appTitle()],
				["upload.vk/t", () => ({ body: { ticket: 1 } })],
				["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: { base_url: "https://q.vk/", key: "k", ts: 1, app_id: 1 },
						},
					}),
				],
				[
					"act=a_check",
					() => ({
						body: {
							ts: 2,
							events: [
								{
									data: {
										type: "success",
										code: 201,
										message: {
											is_production: true,
											urls: { iframe_secure_url: "https://app" },
										},
									},
								},
								{
									data: {
										type: "success",
										code: 202,
										message: { environment: "1" },
									},
								},
							],
						},
					}),
				],
			]),
		);
		const code = await main([], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		const text = out.join("");
		expect(text).toContain("Access token: environment variable");
		expect(text).toContain("vk.ru:  https://app");
		expect(text).toContain("version 9");
		// Between upload:done and the (slow) createGoHostingTask response a
		// phase spinner runs; in non-interactive mode it logs as info.
		expect(text).toContain("Hosting is processing the upload…");
		expect(text).toContain("Waiting for hosting queue");
		// Explicit update flags from the config reach the wire (this run is
		// non-interactive, so unset flags would fail instead).
		expect(uploadServerUrl(spy)).toContain("update_prod=1");
		expect(uploadServerUrl(spy)).toContain("update_dev=1");
	});

	it("deploy maps API errors to exit code 3", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(() => ({
			body: { error: { error_code: 15, error_msg: "nope" } },
		}));
		const code = await main([], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(3);
		expect(err.join("")).toContain("15");
	});

	it("deploy without a token exits 1 with a login hint", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const code = await main([], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(1);
		expect(err.join("")).toContain("vkma-deploy login");
	});

	it("--json mode keeps stdout parseable end-to-end", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(
			route([
				[
					"getGoHostingUploadServer",
					() => ({ body: { response: { upload_url: "https://upload.vk/t" } } }),
				],
				["apps.get?", () => appTitle()],
				["upload.vk/t", () => ({ body: { ticket: 1 } })],
				["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: { base_url: "https://q.vk/", key: "k", ts: 1, app_id: 1 },
						},
					}),
				],
				[
					"act=a_check",
					() => ({
						body: {
							ts: 2,
							events: [
								{ data: { type: "success", code: 200 } },
								{
									data: {
										type: "success",
										code: 201,
										message: {
											is_production: true,
											urls: { iframe_secure_url: "https://app" },
										},
									},
								},
							],
						},
					}),
				],
			]),
		);
		const code = await main(["--json", "--env", "production"], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		const records = out.map(line => JSON.parse(line) as { event: string });
		expect(records.some(record => record.event === "deploy:success")).toBe(true);
		expect(uploadServerUrl(spy)).toContain("environment=2");
	});

	it("login saves credentials without printing the token", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(
			route([
				["get_auth_code", () => ({ body: { auth_code: "A", device_id: "D" } })],
				[
					"code_auth_token",
					() => ({ body: { access_token: "fresh-secret-token", expires_in: 100 } }),
				],
			]),
		);
		const home = path.join(root, "home");
		const opened: string[] = [];
		const code = await main(["login"], {
			stdout,
			stderr,
			stdin, // not a TTY -> the browser must NOT open
			env: env({ XDG_CONFIG_HOME: path.join(home, ".config") }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			openUrl: url => opened.push(url),
		});
		expect(code).toBe(0);
		expect(opened).toEqual([]);
		const text = out.join("");
		expect(text).toContain("Token saved");
		expect(text).not.toContain("fresh-secret-token");
		const stored = JSON.parse(
			await fs.readFile(
				path.join(home, ".config", "vkma", "deploy", "credentials.json"),
				"utf8",
			),
		) as { accessToken: string };
		expect(stored.accessToken).toBe("fresh-secret-token");
	});

	it("keeps the authorization link off JSON stdout and never opens a browser in CI", async () => {
		const spy = createFetchSpy(
			route([
				["get_auth_code", () => ({ body: { auth_code: "A", device_id: "D" } })],
				["code_auth_token", () => ({ body: { access_token: "sample-token" } })],
			]),
		);
		const opened: string[] = [];
		const code = await main(["login", "--json"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ CI: "1", VKMA_APP_ID: "42" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			openUrl: url => opened.push(url),
		});
		expect(code).toBe(0);
		expect(opened).toEqual([]);
		expect(out.map(line => JSON.parse(line))).not.toHaveLength(0);
		expect(out.join("")).not.toContain("code_auth");
		expect(err.join("")).toContain("code_auth?stage=check&code=A");
	});

	it("empty event-205 confirmation code aborts with exit 130 (no --interactive needed)", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(
			route([
				[
					"getGoHostingUploadServer",
					() => ({ body: { response: { upload_url: "https://upload.vk/ticket" } } }),
				],
				["upload.vk/ticket", () => ({ body: { ticket_id: "T" } })],
				["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: { base_url: "https://queue.vk/", key: "k", ts: 1, app_id: 9 },
						},
					}),
				],
				[
					"act=a_check",
					() => ({ body: { ts: 2, events: [{ data: { type: "success", code: 205 } }] } }),
				],
			]),
		);
		const input = new PassThrough();
		// No --interactive flag: the 205 prompt is unconditional for a real
		// interactive terminal (no CI env, see the CI test below).
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "token-1234567890" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// The first line answers the pre-deploy confirmation (Y). The second
		// line (the declined 205 code) must arrive only after the prompt is
		// actually asking: readline eagerly consumes pre-buffered lines and
		// the second one would be lost before its question exists.
		input.write("\n");
		setTimeout(() => input.write("\n"), 30);
		const code = await pending;
		expect(code).toBe(130);
		// Pretty mode renders aborted errors as "canceled"; the detailed
		// message surfaces in --json mode.
		expect(err.join("")).toContain("canceled");
	});

	it("event 205 in CI (even with a pseudo-TTY) fails fast instead of hanging", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(
			route([
				[
					"getGoHostingUploadServer",
					() => ({ body: { response: { upload_url: "https://upload.vk/ticket" } } }),
				],
				["upload.vk/ticket", () => ({ body: { ticket_id: "T" } })],
				["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: { base_url: "https://queue.vk/", key: "k", ts: 1, app_id: 9 },
						},
					}),
				],
				[
					"act=a_check",
					() => ({ body: { ts: 2, events: [{ data: { type: "success", code: 205 } }] } }),
				],
			]),
		);
		// A CI runner with a pseudo-TTY (docker run -t) used to hang on the
		// readline prompt forever. Invariant #5 says CI skips it.
		const code = await main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "token-1234567890", CI: "1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("confirmation code");
	});

	it("--yes never prompts for the event-205 code either (invariant #5)", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(
			route([
				[
					"getGoHostingUploadServer",
					() => ({ body: { response: { upload_url: "https://upload.vk/ticket" } } }),
				],
				["upload.vk/ticket", () => ({ body: { ticket_id: "T" } })],
				["createGoHostingTask", () => ({ body: { response: { version: 9 } } })],
				[
					"subscribeToHostingQueue",
					() => ({
						body: {
							response: { base_url: "https://queue.vk/", key: "k", ts: 1, app_id: 9 },
						},
					}),
				],
				[
					"act=a_check",
					() => ({ body: { ts: 2, events: [{ data: { type: "success", code: 205 } }] } }),
				],
			]),
		);
		const code = await main(["--yes"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "token-1234567890" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(1);
		expect(err.join("")).toContain("confirmation code");
	});

	it("event 205 prompts for the code without --interactive and confirms the deploy", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		let polls = 0;
		const spy = createFetchSpy(async (url: string) => {
			if (url.includes("getGoHostingUploadServer")) {
				return { body: { response: { upload_url: "https://upload.vk/t" } } };
			}
			if (url.includes("upload.vk/t")) {
				return { body: { ticket: 1 } };
			}
			if (url.includes("createGoHostingTask")) {
				return { body: { response: { version: 9 } } };
			}
			if (url.includes("subscribeToHostingQueue")) {
				return {
					body: { response: { base_url: "https://q.vk/", key: "k", ts: 1, app_id: 1 } },
				};
			}
			if (url.includes("apps.confirmDeploy")) {
				return { body: { response: { ok: 1 } } };
			}
			if (url.includes("act=a_check")) {
				polls += 1;
				if (polls === 1) {
					return { body: { ts: 2, events: [{ data: { type: "success", code: 205 } }] } };
				}
				return {
					body: {
						ts: 3,
						events: [
							{
								data: {
									type: "success",
									code: 201,
									message: {
										is_production: true,
										urls: { iframe_secure_url: "https://p" },
									},
								},
							},
							{
								data: {
									type: "success",
									code: 201,
									message: {
										is_production: false,
										urls: { iframe_secure_url: "https://d" },
									},
								},
							},
						],
					},
				};
			}
			return { body: {} };
		});
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// First line: pre-deploy confirm (Y). The 205 code arrives deferred.
		// Readline eats pre-buffered lines eagerly (see the abort test).
		input.write("\n");
		setTimeout(() => input.write("4242\n"), 30);
		const code = await pending;
		expect(code).toBe(0);
		const confirmUrl =
			spy.calls.find(call => call.url.includes("apps.confirmDeploy"))?.url ?? "";
		expect(confirmUrl).toContain("code=4242");
		const text = out.join("");
		expect(text).toContain("confirm deploy on your phone");
		expect(text).toContain("Confirmation code accepted");
	});

	it("login opens the browser only when stdin is a TTY", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(
			route([
				["get_auth_code", () => ({ body: { auth_code: "TTY", device_id: "D" } })],
				["code_auth_token", () => ({ body: { access_token: "tty-token", expires_in: 1 } })],
			]),
		);
		const opened: string[] = [];
		const code = await main(["login"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ XDG_CONFIG_HOME: path.join(root, "home", ".config") }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			openUrl: url => opened.push(url),
		});
		expect(code).toBe(0);
		expect(opened).toEqual(["https://oauth.vk.ru/code_auth?stage=check&code=TTY&revoke=1"]);
	});

	it("pre-deploy confirm: Enter proceeds with the deploy", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("\n");
		const code = await pending;
		expect(code).toBe(0);
		expect(spy.calls.length).toBeGreaterThan(0);
		expect(out.join("")).toContain("Deploy plan:");
		// Warnings render on stderr.
		expect(err.join("")).toContain("production URLs will switch to the new version");
	});

	it("pre-deploy confirm: declining cancels with 130 and zero network calls", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("n\n");
		const code = await pending;
		expect(code).toBe(130);
		// Canceled before preflight/zip/upload: the only request that left
		// the machine is the read-only title lookup for the plan.
		expect(spy.calls.map(call => call.url)).toEqual([
			expect.stringContaining("method/apps.get?"),
		]);
		expect(err.join("")).toContain("canceled");
	});

	it("pre-deploy confirm: CI env var skips the prompt", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		// TTY stdin but no input ever written: if the prompt fired here, the
		// test would hang until timeout.
		const code = await main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1", CI: "1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		expect(spy.calls.length).toBeGreaterThan(0);
	});

	it("pre-deploy confirm: --yes skips the prompt", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const code = await main(["--yes"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		expect(spy.calls.length).toBeGreaterThan(0);
	});

	it("pre-deploy confirm: --dry-run skips the prompt", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const code = await main(["--dry-run"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		expect(spy.calls.length).toBe(0);
		expect(out.join("")).toContain("Dry run");
	});

	it("pre-deploy confirm: --json logs the plan instead of prompting", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: false,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const code = await main(["--json"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		const records = out
			.filter(line => line.trim() !== "")
			.map(
				line =>
					JSON.parse(line) as {
						event: string;
						message: string;
						data?: { plan?: { appId: number } };
					},
			);
		const plan = records.find(record => record.message === "deploy plan");
		expect(plan?.data?.plan?.appId).toBe(42);
	});

	it("non-interactive runs without update flags fail fast (E_UPDATE_FLAG_REQUIRED)", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		// Piped stdin: nothing can be asked.
		const piped = await main([], {
			stdout,
			stderr,
			stdin: { isTTY: false },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// A CI runner with a pseudo-TTY must fail the same way. Even with
		// --yes: automation has to pin its URL-switch policy explicitly.
		const ci = await main(["--yes"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1", CI: "1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(piped).toBe(1);
		expect(ci).toBe(1);
		expect(err.join("")).toContain("--update-prod");
		expect(err.join("")).toContain("update_prod");
		expect(spy.calls.length).toBe(0);
	});

	it("unset update flags are prompted on a TTY; Enter=yes reaches the wire", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// Three answers: update-prod (Y default), update-dev (Y default),
		// then the pre-deploy confirm. Deferred lines. Readline eats
		// pre-buffered input eagerly (see the event-205 test).
		input.write("\n");
		setTimeout(() => input.write("\n"), 30);
		setTimeout(() => input.write("\n"), 60);
		const code = await pending;
		expect(code).toBe(0);
		expect(uploadServerUrl(spy)).toContain("update_prod=1");
		expect(uploadServerUrl(spy)).toContain("update_dev=1");
		// The plan reports where each answer came from.
		expect(out.join("")).toContain("URL switch: prod yes (prompt) · dev yes (prompt)");
	});

	it("declining the update-prod prompt deploys with update_prod=0 (not a cancel)", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("n\n"); // prod: no
		setTimeout(() => input.write("\n"), 30); // dev: Y default
		setTimeout(() => input.write("\n"), 60); // Deploy? Y
		const code = await pending;
		expect(code).toBe(0);
		expect(spy.calls.length).toBeGreaterThan(0);
		expect(uploadServerUrl(spy)).toContain("update_prod=0");
		expect(uploadServerUrl(spy)).toContain("update_dev=1");
		expect(out.join("")).toContain("URL switch: prod no (prompt) · dev yes (prompt)");
	});

	it("declining both update prompts still deploys and warns that no URLs switch", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main([], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("n\n");
		setTimeout(() => input.write("n\n"), 30);
		setTimeout(() => input.write("\n"), 60);
		const code = await pending;
		expect(code).toBe(0);
		expect(uploadServerUrl(spy)).toContain("update_prod=0");
		expect(uploadServerUrl(spy)).toContain("update_dev=0");
		expect(err.join("")).toContain("no URLs will switch");
	});

	it("explicit update flags are never prompted, even on a TTY", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main(["--no-update-prod", "--update-dev"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// Only one answer exists, the pre-deploy confirm. If the update
		// prompts fired too, the run would hang on a missing answer.
		input.write("\n");
		const code = await pending;
		expect(code).toBe(0);
		expect(uploadServerUrl(spy)).toContain("update_prod=0");
		expect(uploadServerUrl(spy)).toContain("update_dev=1");
		expect(out.join("")).toContain("URL switch: prod no (override) · dev yes (override)");
	});

	it("--env dev skips the update-prod question (environment-aware prompts)", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const input = new PassThrough();
		const pending = main(["--env", "dev"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		// Two answers only: update-dev (Y default) and the confirm.
		input.write("\n");
		setTimeout(() => input.write("\n"), 30);
		const code = await pending;
		expect(code).toBe(0);
		expect(uploadServerUrl(spy)).toContain("update_dev=1");
		expect(uploadServerUrl(spy)).not.toContain("update_prod");
	});

	it("--yes on a TTY keeps the VK server default for unset update flags", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const code = await main(["--yes"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		// Upstream `noprompt` parity: unset flags are simply not sent.
		expect(uploadServerUrl(spy)).not.toContain("update_prod");
		expect(uploadServerUrl(spy)).not.toContain("update_dev");
		expect(out.join("")).toContain("URL switch: prod server default · dev server default");
	});

	it("the production update prompt is painted yellow on a color TTY", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const ttyOut: string[] = [];
		const input = new PassThrough();
		const pending = main([], {
			stdout: { write: (text: string) => ttyOut.push(text), isTTY: true },
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("\n");
		setTimeout(() => input.write("\n"), 30);
		setTimeout(() => input.write("\n"), 60);
		const code = await pending;
		expect(code).toBe(0);
		const text = ttyOut.join("");
		// Caution color on the production question (hint included)…
		expect(text).toContain("\x1b[33mUpdate production URLs? (Y/n)");
		// …and only there: the safe dev question and Deploy? stay neutral.
		expect(text).toContain("Update dev URLs? (Y/n)");
		expect(text).not.toContain("\x1b[33mUpdate dev URLs?");
		expect(text).not.toContain("\x1b[33mDeploy?");
		// The plan mirrors the semantics: a switching prod is yellow, dev
		// is not.
		expect(text).toContain("\x1b[33myes (prompt)");
		expect(text).not.toContain("dev \x1b[33m");
	});

	it("NO_COLOR keeps the prompts and the plan color-free", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const ttyOut: string[] = [];
		const input = new PassThrough();
		const pending = main([], {
			stdout: { write: (text: string) => ttyOut.push(text), isTTY: true },
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1", NO_COLOR: "1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("\n");
		setTimeout(() => input.write("\n"), 30);
		setTimeout(() => input.write("\n"), 60);
		const code = await pending;
		expect(code).toBe(0);
		const text = ttyOut.join("");
		expect(text).toContain("Update production URLs? (Y/n)");
		// No yellow (caution) and no dim (server default) anywhere.
		expect(text).not.toContain("\x1b[33m");
		expect(text).not.toContain("\x1b[2m");
	});

	it("login without appId exits 1 with guidance", async () => {
		const code = await main(["login"], { stdout, stderr, stdin, env: env(), cwd: root });
		expect(code).toBe(1);
		const text = err.join("");
		// Login-specific guidance, not the deploy readiness wall.
		expect(text).toContain("appId is required for login");
		expect(text).not.toMatch(/staticPath is required/);
		expect(text).not.toMatch(/at least one platform/);
	});

	it("login --interactive prompts for a missing appId", async () => {
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ staticPath: "./build" }),
		);
		const spy = createFetchSpy(
			route([
				["get_auth_code", () => ({ body: { auth_code: "AC", device_id: "D" } })],
				[
					"code_auth_token",
					() => ({ body: { access_token: "prompted-token", expires_in: 1 } }),
				],
			]),
		);
		const input = new PassThrough();
		const pending = main(["login", "--interactive"], {
			stdout,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ XDG_CONFIG_HOME: path.join(root, "home", ".config") }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			openUrl: () => {},
		});
		// PassThrough buffers, so writing before the prompt starts is fine.
		input.write("777\n");
		const code = await pending;
		expect(code).toBe(0);
		expect(spy.calls[0]?.url).toContain("mini_app_id=777");
	});

	it("activates the native proxy when the config has a proxy field", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
				proxy: "http://proxy.corp:8080",
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const proxyCalls: Record<string, string>[] = [];
		const code = await main([], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "token-1234567890" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			setGlobalProxyFromEnv: envLike => proxyCalls.push(envLike ?? {}),
		});
		expect(code).toBe(0);
		expect(proxyCalls).toEqual([
			{ HTTP_PROXY: "http://proxy.corp:8080", HTTPS_PROXY: "http://proxy.corp:8080" },
		]);
		expect(out.join("")).toContain("Using proxy http://proxy.corp:8080 (from config proxy)");
	});

	it("leaves routing alone when no proxy source is configured", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const proxyCalls: Record<string, string>[] = [];
		const code = await main([], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "token-1234567890" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			setGlobalProxyFromEnv: envLike => proxyCalls.push(envLike ?? {}),
		});
		expect(code).toBe(0);
		expect(proxyCalls).toEqual([]);
		expect(out.join("")).not.toContain("Using proxy");
	});
});

describe("app name in the deploy plan", () => {
	/** A deployable project with every switch pinned: safe to run non-interactively. */
	async function makeDeployableProject(): Promise<void> {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
	}

	/** deployRoute() with `apps.get` answering something else (first match wins). */
	function withTitleLookup(responder: () => MockResponseSpec): Parameters<typeof route>[0] {
		return [["apps.get?", responder], ...deployRoute()];
	}

	/** One deploy run; `tokenEnv` defaults to a token in the environment. */
	function run(
		argv: readonly string[],
		spy: FetchSpy,
		tokenEnv: Record<string, string | undefined> = { VKMA_ACCESS_TOKEN: "cli-token-1" },
	): Promise<number> {
		return main(argv, {
			stdout,
			stderr,
			stdin,
			env: env(tokenEnv),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
	}

	const NO_APP: () => MockResponseSpec = () => ({
		body: { response: { count: 0, items: [] } },
	});

	/** The plan's rows in print order, starting at `app:` (which ends with the config path). */
	function planRows(): string[] {
		const lines = out.join("").split("\n");
		return lines.slice(lines.findIndex(line => line.startsWith("  app:")));
	}

	it("prints the name under the app line, in the plan's value column", async () => {
		await makeDeployableProject();
		const spy = createFetchSpy(route(deployRoute()));
		expect(await run([], spy)).toBe(0);
		// Same value column as the other plan rows; the id keeps its own line.
		expect(planRows()[0]).toMatch(/^  app:        42/);
		expect(planRows()[1]).toBe(`  name:       ${APP_TITLE}`);
		expect(planRows()[2]).toMatch(/^  target:/);
	});

	it("fetches the title with apps.get as the run's first request", async () => {
		await makeDeployableProject();
		const spy = createFetchSpy(route(deployRoute()));
		expect(await run([], spy)).toBe(0);
		// The plan shows the name before "Deploy?", so the read-only lookup
		// opens the run; nothing of the bundle has left yet.
		expect(spy.calls[0]?.url.startsWith("https://api.vk.ru/method/apps.get?")).toBe(true);
		const lookup = spy.calls[0]?.url ?? "";
		expect(lookup).toContain("app_id=42");
		expect(lookup).toContain("app_fields=title");
		expect(lookup).toContain(`access_token=${encodeURIComponent("cli-token-1")}`);
		expect(lookup).toContain("v=5.199");
		expect(lookup).toContain("cli_version=2");
		// Invariant #3 holds for the new call's output too.
		expect(out.join("")).not.toContain("cli-token-1");
	});

	it("looks the title up with the stored credentials when no token is configured", async () => {
		await makeDeployableProject();
		await saveCredentials({ accessToken: "stored-token-12345" }, env());
		const spy = createFetchSpy(route(deployRoute()));
		expect(await run([], spy, {})).toBe(0);
		expect(spy.calls[0]?.url).toContain(
			`access_token=${encodeURIComponent("stored-token-12345")}`,
		);
		expect(out.join("")).toContain(`  name:       ${APP_TITLE}`);
	});

	it("no name line when VK knows no such app", async () => {
		await makeDeployableProject();
		const spy = createFetchSpy(route(withTitleLookup(NO_APP)));
		expect(await run([], spy)).toBe(0);
		// The plan closes up over the missing row: app, then target.
		expect(planRows()[0]).toMatch(/^  app:        42/);
		expect(planRows()[1]).toMatch(/^  target:/);
	});

	const LOOKUP_FAILURES: [string, () => MockResponseSpec][] = [
		["a VK error", () => ({ body: { error: { error_code: 15, error_msg: "Access denied" } } })],
		["a malformed payload", () => ({ body: {} })],
		["an HTML error page", () => ({ body: "<!DOCTYPE html><html></html>" })],
	];
	it.each(LOOKUP_FAILURES)(
		"no name line on %s — the deploy itself still succeeds",
		async (_label, responder) => {
			await makeDeployableProject();
			const spy = createFetchSpy(route(withTitleLookup(responder)));
			expect(await run([], spy)).toBe(0);
			expect(out.join("")).toContain("version 9");
			expect(out.join("")).not.toContain("name:");
		},
	);

	it("a network failure of the lookup is tried once and never fails the deploy", async () => {
		await makeDeployableProject();
		let lookups = 0;
		const spy = createFetchSpy(
			route(
				withTitleLookup(() => {
					lookups += 1;
					throw new Error("ECONNRESET");
				}),
			),
		);
		expect(await run([], spy)).toBe(0);
		// Decoration gets one attempt: no backoff sequence before the deploy.
		expect(lookups).toBe(1);
		expect(out.join("")).not.toContain("name:");
	});

	it("--json carries the name in the plan record, null when unfetchable", async () => {
		await makeDeployableProject();
		const planOf = (): unknown =>
			out
				.filter(line => line.trim() !== "")
				.map(
					line =>
						JSON.parse(line) as {
							message: string;
							data?: { plan?: Record<string, unknown> };
						},
				)
				.find(record => record.message === "deploy plan")?.data?.plan;

		const named = createFetchSpy(route(deployRoute()));
		expect(await run(["--json"], named)).toBe(0);
		expect(planOf()).toMatchObject({ appId: 42, name: APP_TITLE });

		out = [];
		const unnamed = createFetchSpy(route(withTitleLookup(NO_APP)));
		expect(await run(["--json"], unnamed)).toBe(0);
		expect(planOf()).toMatchObject({ appId: 42, name: null });
	});

	it("no lookup without a token; the flow still reports the missing token", async () => {
		await makeDeployableProject();
		const spy = createFetchSpy(route(deployRoute()));
		expect(await run([], spy, {})).toBe(1);
		expect(err.join("")).toContain("vkma-deploy login");
		expect(hasTitleLookup(spy)).toBe(false);
	});

	it("--quiet prints no plan and makes no lookup", async () => {
		await makeDeployableProject();
		const spy = createFetchSpy(route(deployRoute()));
		expect(await run(["--quiet"], spy)).toBe(0);
		expect(hasTitleLookup(spy)).toBe(false);
		expect(uploadServerUrl(spy)).toContain("app_id=42");
	});

	it("control characters in the title never reach the terminal", async () => {
		await makeDeployableProject();
		// An escape, a newline and a bidi override: remote data is text.
		const spy = createFetchSpy(
			route(withTitleLookup(() => appTitle("Evil\u001b[31m\n\u202eapp"))),
		);
		expect(await run([], spy)).toBe(0);
		const text = out.join("");
		expect(text).toContain("\n  name:       Evil [31m app\n");
		expect(text).not.toContain("\u001b");
		expect(text).not.toContain("\u202e");
	});

	it("Ctrl+C during the lookup aborts before a plan is printed", async () => {
		await makeDeployableProject();
		const controller = new AbortController();
		const spy = createFetchSpy(
			route(
				withTitleLookup(() => {
					controller.abort();
					throw new Error("socket gone");
				}),
			),
		);
		const code = await main([], {
			stdout,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			signal: controller.signal,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(130);
		expect(out.join("")).not.toContain("Deploy plan:");
		expect(spy.calls.length).toBe(1);
	});
});

describe("OSC 7501 status reports", () => {
	// The protocol is literally defined by these escape bytes.
	// oxlint-disable-next-line eslint/no-control-regex
	const OSC = /\x1b\]7501;/g;
	const reports = (text: string): string[] => text.split("\x1b\\");

	function ttyStdout(): { write(text: string): void; isTTY: boolean; writes: string[] } {
		const buffer: string[] = [];
		return { write: text => buffer.push(text), isTTY: true, writes: buffer };
	}

	it("reports working blocks with upload progress and a final done", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const outStream = ttyStdout();
		const code = await main(["--status"], {
			stdout: outStream,
			stderr,
			stdin: { isTTY: false },
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		const text = outStream.writes.join("");
		expect(text.match(OSC)).not.toBeNull();
		const closed = reports(text.slice(0, -1)); // each record ends with ESC \
		const states = closed
			.filter(part => part.includes("state="))
			.map(part => part.split("state=")[1]?.split(":")[0]);
		expect(states[0]).toBe("working");
		expect(states.at(-1)).toBe("done");
		// Upload progress reached the terminal as integer percent records.
		expect(closed.some(part => part.includes("progress=10"))).toBe(true);
		// The upload's 100% is not followed by a residual error/idle record.
		expect(states).not.toContain("error");
		// One final done record carries the version.
		const done = closed.findLast(part => part.includes("state=done")) ?? "";
		const msg = done.split(":").find(pair => pair.startsWith("msg="));
		expect(Buffer.from((msg ?? "").slice(4), "base64").toString("utf8")).toBe(
			"Deployed version 9",
		);
	});

	it("reports blocked while the pre-deploy prompt waits, idle on decline", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const outStream = ttyStdout();
		const input = new PassThrough();
		const pending = main(["--status"], {
			stdout: outStream,
			stderr,
			stdin: { isTTY: true },
			input,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		input.write("n\n");
		const code = await pending;
		expect(code).toBe(130);
		// Nothing was uploaded; the title lookup for the plan was the only request.
		expect(hasTitleLookup(spy)).toBe(true);
		expect(spy.calls.length).toBe(1);
		const text = outStream.writes.join("");
		const closed = reports(text);
		expect(closed.some(part => part.includes("state=blocked:kind=question"))).toBe(true);
		const last = closed[closed.length - 2] ?? "";
		expect(last).toContain("state=idle");
	});

	it("maps a failing deploy onto the error state", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(() => ({
			body: { error: { error_code: 15, error_msg: "VK said no" } },
		}));
		const outStream = ttyStdout();
		const code = await main(["--status"], {
			stdout: outStream,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(3);
		const closed = reports(outStream.writes.join(""));
		const errorRecord = closed.find(part => part.includes("state=error")) ?? "";
		expect(errorRecord).toContain("state=error");
		// Invariant #3: the error text is redacted (base64 must not decode
		// the token, and nothing raw leaks alongside it).
		expect(outStream.writes.join("")).not.toContain("cli-token-1");
	});

	it("stays off by default and without a TTY even with --status", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({ appId: 42, staticPath: "./build", endpoints: { web: "index.html" } }),
		);
		const spy = createFetchSpy(route(deployRoute()));

		// Not a TTY: nothing at all, --status or not.
		const plain = ttyStdout();
		await main(["--status"], {
			stdout: { write: text => plain.writes.push(text), isTTY: false },
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(plain.writes.join("")).not.toMatch(OSC);

		// TTY, but the feature is opt-in: no --status, no records.
		const disabled = ttyStdout();
		await main([], {
			stdout: disabled,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(disabled.writes.join("")).not.toMatch(OSC);
	});

	it("never emits in --json even on a real TTY", async () => {
		await makeProject();
		await fs.writeFile(
			path.join(root, "vkma-deploy.config.json"),
			JSON.stringify({
				appId: 42,
				staticPath: "./build",
				endpoints: { web: "index.html" },
				updateProd: true,
				updateDev: true,
			}),
		);
		const spy = createFetchSpy(route(deployRoute()));
		const outStream = ttyStdout();
		// --status is passed to prove --json's gate alone keeps stdout
		// escape-free (the reporter's other gates would hide it otherwise).
		const code = await main(["--status", "--json"], {
			stdout: outStream,
			stderr,
			stdin,
			env: env({ VKMA_ACCESS_TOKEN: "cli-token-1" }),
			cwd: root,
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
		});
		expect(code).toBe(0);
		const text = outStream.writes.join("");
		expect(text.match(OSC)).toBeNull();
		// Every line stays parseable JSON.
		for (const line of text.trimEnd().split("\n")) {
			expect(() => JSON.parse(line)).not.toThrow();
		}
	});
});
