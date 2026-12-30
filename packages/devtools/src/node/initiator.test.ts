import { resolve as absolute } from "node:path";
import { parseInitiator } from "@vkma.dev/protocol";
import { createServer, normalizePath } from "vite";
import { expect, test } from "vitest";
import { viteInitiator } from "./initiator.ts";

test("a workspace hook survives capture before the renderer, without leaking the machine path", async () => {
	const hook = normalizePath(absolute("../ui/dist/hook.js"));
	const url = `/@fs/${hook.replace(/^\//, "")}`;
	const server = await createServer({
		configFile: false,
		server: { middlewareMode: true, hmr: false, watch: null },
		optimizeDeps: { noDiscovery: true },
		plugins: [
			{
				name: "linked-hook",
				resolveId(id) {
					return id === url ? hook : null;
				},
				load(id) {
					return id === hook
						? {
								code: "send();",
								map: {
									version: 3,
									sources: ["../src/hook.ts"],
									names: [],
									mappings: "AAEA",
								},
							}
						: null;
				},
			},
		],
	});
	try {
		await server.transformRequest(url);
		const frames = parseInitiator(
			`Error
    at Object.emit (https://app.test/tap.js:1:10)
    at https://app.test/bridge.js:1:30
    at Object.send (https://app.test/bridge.js:1:20)
    at https://app.test${url}?sign=secret:1:1
    at callback (https://app.test/node_modules/.vite/deps/runtime.js:2:3)`,
			"https://app.test",
		);
		expect(JSON.stringify(frames)).not.toMatch(/@fs|secret|devtools/);
		expect(frames?.map(viteInitiator(server))).toMatchObject([
			{
				file: "packages/ui/src/hook.ts",
				library: "ui",
				line: 3,
				column: 1,
				editor: { file: "../ui/src/hook.ts" },
			},
			{ file: "/node_modules/.vite/deps/runtime.js" },
		]);
		const map =
			server.environments.client.moduleGraph.urlToModuleMap.get(url)?.transformResult?.map;
		Object.assign(map!, { ignoreList: [0] });
		expect(viteInitiator(server)(frames![0]!).ignored).toBe(true);
		Object.assign(map!, { sources: ["../../../../outside.ts"] });
		const fallback = viteInitiator(server)(frames![0]!);
		expect(fallback).toMatchObject({
			file: "packages/ui/dist/hook.js",
			line: 1,
			ignored: true,
		});
		expect(fallback).not.toHaveProperty("editor");
	} finally {
		await server.close();
	}
});

test("map served TS modules only, with one-based columns and the app base for editor links", async () => {
	const server = await createServer({
		configFile: false,
		base: "/app/",
		server: { middlewareMode: true, hmr: false, watch: null },
		optimizeDeps: { noDiscovery: true },
		plugins: [
			{
				name: "initiator-fixture",
				resolveId(id) {
					return id === "/fixture.ts" ? `${process.cwd()}/fixture.ts` : null;
				},
				load(id) {
					if (id.endsWith("/fixture.ts")) {
						return "type Input = string;\nexport const run = (x: Input) => send(x);";
					}
					return null;
				},
			},
		],
	});
	try {
		const resolve = viteInitiator(server);
		const frame = { file: "/app/fixture.ts", line: 1, column: 1 };
		expect(resolve(frame)).toEqual(frame);
		const result = await server.transformRequest("/fixture.ts");
		const before = result!.code.split("send(")[0]!.split("\n");
		expect(
			resolve({ ...frame, line: before.length, column: before.at(-1)!.length + 1 }),
		).toEqual({
			file: "fixture.ts",
			line: 2,
			column: 34,
			editor: { file: "fixture.ts", base: "/app/" },
		});
		expect(resolve({ ...frame, line: 9999 })).not.toHaveProperty("editor");
	} finally {
		await server.close();
	}
});
