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
	isShareable,
	withToken,
} from "./sandbox-call.ts";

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
