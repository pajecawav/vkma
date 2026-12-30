import { expect, test } from "vitest";
import {
	apiMethod,
	authResponse,
	okMethod,
	localTokenSlot,
	readToken,
	tokenRequest,
	replayRequest,
	callCode,
	blockedField,
	isShareable,
	withToken,
} from "./sandbox-call.ts";

// Execute only the snippets generated from the fixed fixtures below.
function snippet(code: string, bridge: object) {
	// oxlint-disable-next-line typescript/no-implied-eval
	const run = new Function("bridge", "location", `return (async()=>{${code}})()`);
	return (search: string) => run(bridge, { search });
}

test("public Bridge fields are shareable but private fields and URL parameters stay local", () => {
	const params = { signed: false, hashtag: "summer", vk_access_token_settings: "photos" };
	expect(isShareable({ name: "Custom", params })).toBe(true);
	const link = "https://example.org/items?item=17#details";
	const call = { name: "VKWebAppShare", params: { ...params, link } };
	expect(blockedField(call)).toBe("params.link");
	expect(blockedField({ name: "Custom", params: { link: "/items?tracking=unknown" } })).toBe(
		"params.link",
	);
	expect(isShareable({ name: "Custom", params: { link: "https://example.org" } })).toBe(true);
	expect(callCode(call, 42)).toContain(link);
	expect(blockedField({ name: "Custom", params: { secret: "private" } })).toBe("params.secret");
});

test("generated code resolves current URL IDs and mixed strings before calling the bridge", async () => {
	const params = {
		user_id: "{{vk_user_id}}",
		items: ['`$&"{{vk_user_id}},{{vk_group_id}}'],
		nested: { vk: "{{vk_group_id}}" },
	};
	const code = callCode({ name: "Custom", params }, 1);
	const calls: unknown[] = [];
	const bridge = { send: (name: string, args: unknown) => calls.push([name, args]) };
	const run = snippet(code, bridge);
	await expect(run("?vk_user_id=42")).rejects.toThrow("vk_group_id");
	expect(calls).toHaveLength(0);
	await run("?vk_user_id=42&vk_group_id=9");
	expect(calls).toEqual([["Custom", { user_id: 42, items: ['`$&"42,9'], nested: { vk: "9" } }]]);
});

test("code acquires a session token after launch validation, but uses a manual token literally", async () => {
	const call = replayRequest(apiMethod, {
		method: "users.get",
		params: { access_token: "wire", user_id: "{{vk_user_id}}" },
	});
	const calls: unknown[] = [];
	const bridge = {
		send: (name: string, params: unknown) => {
			calls.push([name, params]);
			return { access_token: "fresh" };
		},
	};
	const run = snippet(callCode(call, 42, "photos"), bridge);
	await expect(run("")).rejects.toThrow("vk_user_id");
	expect(calls).toEqual([]);
	await run("?vk_user_id=57");
	expect(calls).toEqual([
		["VKWebAppGetAuthToken", { app_id: 42, scope: "photos" }],
		[apiMethod, { method: "users.get", params: { user_id: 57, access_token: "fresh" } }],
	]);
	const manual = callCode(withToken(call, "manual"), 42, "photos");
	expect(manual).toContain('"access_token": "manual"');
	expect(manual).not.toContain("VKWebAppGetAuthToken");
});

test("only explicit auth results expose VK and OK tokens, never other secrets", () => {
	const tokens = { access_token: "vk", local_access_token: "ok" };
	const payload = { ...tokens, scope: "photos", secret: "hidden", nested: tokens };
	const masked = { access_token: "[redacted]", local_access_token: "[redacted]" };
	const rest = { scope: "photos", secret: "[redacted]", nested: masked };
	expect(authResponse(payload, false)).toEqual({
		data: { ...tokens, ...rest },
		authTokens: tokens,
	});
	expect(authResponse(payload, true)).toEqual({ data: { ...masked, ...rest } });
	expect(payload.secret).toBe("hidden");
});

test("local authorization only accepts the local credential for the current app", () => {
	const request = tokenRequest(23, "friends", true);
	expect(request.params).toEqual({ app_id: 23, scope: "friends", append_local: true });
	const data = { access_token: "vk-only", local_access_token: "ok-only" };
	expect(readToken(request, data, 23)?.value).toBe("ok-only");
	expect(readToken(request, { access_token: "vk-only" }, 23)).toBeUndefined();
	expect(readToken(request, data, 24)).toBeUndefined();
	expect(readToken(tokenRequest(23, "", false), data, 23)?.value).toBe("vk-only");
});

test("both OK request forms replay and copy with local authorization and no VK version", () => {
	for (const name of [apiMethod, okMethod]) {
		const request = replayRequest(name, {
			...(name === apiMethod && { use_local: true }),
			method: "users.getCurrentUser",
			params: {
				access_token: "ok-only",
				...(name === okMethod && { application_key: "public" }),
			},
		});
		expect(request.params["params"]).toMatchObject({ access_token: localTokenSlot });
		expect(isShareable(request)).toBe(true);
		expect(isShareable(withToken(request, "ok-only"))).toBe(false);
		const code = callCode(request, 23, "friends");
		expect(code).toContain('"append_local": true');
		expect(code).toContain("local_access_token: access_token");
		expect(code).toContain(`bridge.send("${name}"`);
		expect(code).not.toContain("ok-only");
		expect(code).not.toContain('"v":');
	}
});
