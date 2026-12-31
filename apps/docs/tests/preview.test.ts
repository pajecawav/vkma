import { readFileSync } from "node:fs";
import { preview } from "vite";
import { expect, it } from "vitest";

it("serves built Markdown and text as UTF-8 without changing HTML responses", async () => {
	const server = await preview({
		configFile: "vite.preview.mjs",
		preview: { host: "127.0.0.1", port: 0 },
	});
	try {
		const get = (path: string) => fetch(new URL(path, server.resolvedUrls!.local[0]));
		for (const path of ["/create-app/presets.md", "/llms.txt", "/en/llms-full.txt"]) {
			const response = await get(`${path}?test=1`);
			const type = path.endsWith(".md") ? "text/markdown" : "text/plain";
			expect(response.headers.get("content-type"), path).toBe(`${type}; charset=utf-8`);
			expect(await response.text()).toBe(readFileSync(`dist${path}`, "utf8"));
		}
		for (const path of ["/", "/create-app/presets/", "/en/bridge"]) {
			const response = await get(path);
			expect(response.status, path).toBe(200);
			expect(response.headers.get("content-type")).toMatch(/^text\/html/);
		}
		const missing = await get("/en/missing.md");
		expect(missing.status).toBe(404);
		expect(missing.headers.get("content-type")).toMatch(/^text\/html/);
		expect(await missing.text()).toContain('<html lang="en"');
	} finally {
		await server.close();
	}
});
