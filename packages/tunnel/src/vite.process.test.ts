import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { installFakeCloudflared } from "./test-utils.ts";

const viteCli = fileURLToPath(new URL("./bin/vite.js", import.meta.resolve("vite/package.json")));

it.skipIf(process.platform === "win32").each([
	{ command: "dev", signal: "SIGINT" as const, starting: true },
	{ command: "dev", signal: "SIGTERM" as const, starting: false },
	{ command: "preview", signal: "SIGINT" as const, starting: false },
	{ command: "preview", signal: "SIGTERM" as const, starting: false },
])(
	"reaps cloudflared on $command $signal (during startup: $starting)",
	async ({ command, signal, starting }) => {
		const root = await fs.mkdtemp(path.join(import.meta.dirname, ".vite-process-"));
		try {
			const { env, stateDir } = await installFakeCloudflared(root, {
				XDG_DATA_HOME: root,
				FAKE_CF_HANG_TERM: "1",
				...(starting ? { FAKE_CF_NO_URL: "1" } : {}),
			});
			await fs.mkdir(path.join(root, "dist"));
			await fs.writeFile(
				path.join(root, "dist/index.html"),
				"<title>Preview fixture</title>",
			);
			await fs.writeFile(path.join(root, "index.html"), "<title>Dev fixture</title>");
			const config = path.join(root, "vite.config.mjs");
			await fs.writeFile(
				config,
				`
			import { vkmaTunnel } from ${JSON.stringify(path.join(import.meta.dirname, "vite.ts"))};
			import { cloudflaredTimings } from ${JSON.stringify(path.join(import.meta.dirname, "providers/cloudflared.ts"))};
			globalThis.fetch = async () => new Response(null, { status: 200 });
			Object.assign(cloudflaredTimings, { termGraceMs: 200, killGraceMs: 200, warmupMinDelayMs: 10 });
			export default {
				server: { port: 0 },
				preview: { port: 0 },
				plugins: [vkmaTunnel({ provider: "cloudflared", keepAlive: false })],
			};
		`,
			);
			const vite = spawn(process.execPath, [viteCli, command, "--config", config], {
				cwd: root,
				env,
				stdio: ["pipe", "pipe", "pipe"],
			});
			const closed = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>(
				resolve => {
					vite.once("close", (code, signal) => resolve({ code, signal }));
				},
			);
			let output = "";
			vite.stdout?.on("data", (chunk: Buffer) => {
				output += chunk.toString();
			});
			vite.stderr?.on("data", (chunk: Buffer) => {
				output += chunk.toString();
			});
			let connectorPid: number | undefined;
			try {
				await vi.waitFor(
					async () => {
						const info = await fs.readFile(path.join(stateDir, "argv-1.json"), "utf8");
						connectorPid = (JSON.parse(info) as { pid: number }).pid;
						if (!starting) {
							expect(output).toContain("https://fake-tunnel-1.trycloudflare.com");
						}
					},
					{ timeout: 5000 },
				);
				vite.kill(signal);
				let exit: Awaited<typeof closed> | undefined;
				void closed.then(result => {
					exit = result;
				});
				await vi.waitFor(() => expect(exit).toBeDefined(), { timeout: 3000 });
				expect(connectorPid).toBeDefined();
				expect(() => process.kill(connectorPid as number, 0)).toThrow(/ESRCH/);
				expect(exit?.signal).toBeNull();
			} catch (error) {
				throw new Error(`Vite ${command} output:\n${output}`, { cause: error });
			} finally {
				vite.kill("SIGKILL");
				if (connectorPid !== undefined) {
					try {
						process.kill(connectorPid, "SIGKILL");
					} catch {
						// Already reaped.
					}
				}
				await closed;
			}
		} finally {
			await fs.rm(root, { recursive: true, force: true });
		}
	},
	12_000,
);
