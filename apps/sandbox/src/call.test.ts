import { expect, test } from "vitest";
import {
	apiMethod,
	decodeCall,
	encodeCall,
	isShareable,
	parseCall,
	sandboxLink,
	tokenSlot,
	withCall,
	withToken,
} from "./call";

test("panel links open an editable request without wire credentials or tracking ids", () => {
	const payload = {
		request_id: "old",
		params: { access_token: "private", v: "5.199" },
		method: "users.get",
	};
	const link = new URL(sandboxLink(apiMethod, payload)!);
	expect(link.pathname).toBe("/app55000000");
	expect(decodeCall(link.hash)).toEqual({
		name: apiMethod,
		params: { method: "users.get", params: { access_token: tokenSlot, v: "5.199" } },
	});
	expect(payload.params.access_token).toBe("private");
	expect(sandboxLink("Custom", { secret: "private" })).toBeUndefined();
	expect(sandboxLink("Custom", { message: "a".repeat(6001) })).toBeUndefined();
	expect(sandboxLink("Custom", [])).toBeUndefined();
});
import { diffResponses } from "@vkma.dev/ui";
import { inspectorUrl } from "./inspector";

test("editing a request keeps the Inspector target but a clean share omits it", () => {
	const call = parseCall("CustomMethod", { v: ["☀️", "тест & ? # /"], request_id: "old" });
	const encoded = encodeCall(call);
	const inspector = `id=vkma-inspect-example&k=${"A".repeat(120)}`;
	const hash = withCall("#" + inspector, encoded);
	expect(inspectorUrl(hash)).toBe(`https://inspect.vkma.dev/inspector.js?${inspector}`);
	expect(decodeCall(hash)).toEqual({
		name: "CustomMethod",
		params: { v: ["☀️", "тест & ? # /"] },
	});
	expect(withCall(hash, "")).toEqual(inspector);
	expect(inspectorUrl("#call=" + encoded)).toBeUndefined();
	expect(inspectorUrl("#id=vkma-inspect-example")).toBeUndefined();
});

test("imports an actual Test Tool hash and rejects bad drafts", () => {
	expect(
		decodeCall(
			"#/JTdCJTIyZXZfaW5wJTIyJTNBJTIyVktXZWJBcHBHZXRDbGllbnRWZXJzaW9uJTIyJTJDJTIyZXZfZF9pbnAlMjIlM0ElMjIlN0IlN0QlMjIlN0Q=",
		),
	).toEqual({ name: "VKWebAppGetClientVersion", params: {} });
	expect(() => decodeCall("#call=v1.%07")).toThrow();
	expect(() => parseCall("VKWebAppGetConfig", [])).toThrow();
});

test("the public link excludes credentials in nested API and storage payloads", () => {
	expect(
		isShareable(parseCall("VKWebAppCallAPIMethod", { params: { access_token: "private" } })),
	).toBe(false);
	expect(isShareable(parseCall("VKWebAppStorageSet", { key: "secret", value: "private" }))).toBe(
		false,
	);
	expect(isShareable(parseCall("VKWebAppStorageGet", { keys: ["theme"] }))).toBe(true);
});

test("session substitution only affects outgoing API params; other credentials still block sharing", () => {
	const call = parseCall(apiMethod, {
		method: "users.get",
		params: { access_token: tokenSlot, v: "5.199" },
	});
	const outgoing = withToken(call, "session-only");
	expect(outgoing.params.params).toEqual({ access_token: "session-only", v: "5.199" });
	expect(isShareable(outgoing)).toBe(false);
	expect(isShareable(call)).toBe(true);
	expect(isShareable(withToken(call, ""))).toBe(true);
	expect(isShareable(parseCall(apiMethod, { ...call.params, secret: "private" }))).toBe(false);
	expect(decodeCall(`call=${encodeCall(call)}`)?.params.params).toEqual({
		access_token: tokenSlot,
		v: "5.199",
	});
});

test("response diff ignores key order, distinguishes absent and null, and bounds large arrays", () => {
	const { changes } = diffResponses({ a: true, rows: [1, null] }, { rows: [2], a: true });
	expect(changes).toEqual([
		{ path: "$.rows[0]", before: 1, after: 2 },
		{ path: "$.rows[1]", before: null, after: undefined },
	]);
	expect(
		diffResponses(
			[],
			Array.from({ length: 220 }, (_, i) => i),
		).truncated,
	).toBe(true);
});
