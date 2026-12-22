import { createServer } from "node:http";
import { catalogue } from "@vkma.dev/bridge-schema/catalogue";
import { initDevframe } from "devframe/initiate";
import { expect, it } from "vitest";
import { stopStatusUpdates, vkmaDevframe } from "./definition.ts";
import { bridgeContract } from "./mcp-contract.ts";
import { RESPONSE_BYTES } from "./mcp-redact.ts";
import { vkmaMcp } from "./mcp.ts";

it("returns self-contained contracts for methods and receive-only events", () => {
	for (const name of new Set([
		...Object.keys(catalogue.props),
		...Object.keys(catalogue.receive),
	])) {
		const contract = bridgeContract(name);
		const json = JSON.stringify(contract, null, 2);
		expect(Buffer.byteLength(json)).toBeLessThanOrEqual(RESPONSE_BYTES);
		for (const [, ref] of json.matchAll(/"\$ref": "#\/\$defs\/([^"]+)"/g)) {
			expect(contract.$defs[ref!], `${name} → ${ref}`).toBeDefined();
		}
	}
	expect(bridgeContract("VKWebAppUpdateConfig")).toMatchObject({
		kind: "event",
		request: undefined,
		params: undefined,
		receive: { $ref: "#/$defs/ParentConfigData" },
	});
	expect(bridgeContract("VKWebAppLibverifyRequest").receive).toBeUndefined();
	expect(() => bridgeContract("constructor")).toThrow("Unknown Bridge entry");
});

it("serves diagnostics and resources over the authenticated Devframe HTTP route", async () => {
	const instance = initDevframe(vkmaDevframe, {
		base: "/test/",
		server: createServer(),
		distDir: false,
		mcp: vkmaMcp({
			path: "debug",
			authorization: "test-token",
			prompts: [
				{ name: "watch-bridge", get: () => ({ messages: [], description: "custom" }) },
			],
		}),
	});
	const send = (method: string, params: object, token = "test-token") =>
		instance.handler(
			new Request("http://localhost/test/debug", {
				method: "POST",
				headers: {
					origin: "http://localhost",
					authorization: `Bearer ${token}`,
					accept: "application/json, text/event-stream",
					"content-type": "application/json",
				},
				body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
			}),
		);
	const call = async (method: string, params = {}) => {
		const response = await send(method, params);
		expect(response.status).toBe(200);
		const text = await response.text();
		return JSON.parse(text.match(/^data: (.+)$/m)?.[1] ?? text) as unknown;
	};
	try {
		expect((await send("resources/list", {}, "wrong")).status).toBe(401);
		expect(await call("prompts/list")).toMatchObject({
			result: {
				prompts: expect.arrayContaining(
					["diagnose-bridge", "debug-method", "watch-bridge", "compare-clients"].map(
						name => expect.objectContaining({ name }),
					),
				),
			},
		});
		expect(await call("prompts/get", { name: "watch-bridge" })).toMatchObject({
			result: { description: "custom" },
		});
		expect(await call("prompts/get", { name: "debug-method" })).toHaveProperty("error");
		expect(
			await call("prompts/get", {
				name: "debug-method",
				arguments: { method: "VKWebAppOpenApp" },
			}),
		).toMatchObject({
			result: {
				messages: [
					{ content: { text: expect.stringContaining("vkma://bridge/VKWebAppOpenApp") } },
				],
			},
		});
		expect(await call("resources/list")).toMatchObject({
			result: {
				resources: expect.arrayContaining([
					expect.objectContaining({ uri: "vkma://clients" }),
					expect.objectContaining({ uri: "vkma://bridge" }),
				]),
			},
		});
		expect(await call("resources/templates/list")).toMatchObject({
			result: {
				resourceTemplates: expect.arrayContaining([
					expect.objectContaining({ uriTemplate: "vkma://bridge/{method}" }),
				]),
			},
		});
		const read = async (uri: string) => {
			const response = await call("resources/read", { uri });
			expect(response).toHaveProperty("result.contents.0.text");
			return JSON.parse(
				(response as { result: { contents: [{ text: string }] } }).result.contents[0].text,
			) as unknown;
		};
		expect(await read("vkma://bridge/VKWebAppOpenApp")).toMatchObject({
			params: { app_id: 0 },
			events: { result: "VKWebAppOpenAppResult", failed: "VKWebAppOpenAppFailed" },
			$defs: { OpenAppOptions: { required: ["app_id"] } },
		});
		expect(await read("vkma://clients")).toMatchObject({ status: "ok", clients: [] });
		expect(await read("vkma://clients/unknown/events")).toEqual({ status: "unknown-client" });
		expect(
			await call("resources/read", { uri: "vkma://clients/a/requests/1e3" }),
		).toHaveProperty("error");
	} finally {
		stopStatusUpdates(await instance.context);
		await instance.close();
	}
});
