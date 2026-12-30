import { createServer } from "vite";
import { expect, test } from "vitest";
import { viteInitiator } from "./initiator.ts";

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
