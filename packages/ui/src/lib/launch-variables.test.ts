import { expect, test } from "vitest";
import { resolveLaunch } from "./launch-variables.ts";
import { completions, methodSchema, schemaHelp } from "./params-schema.ts";

test("substitutes public values once, keeping IDs numeric and CSV, text and object keys intact", () => {
	const params = {
		app_id: "{{vk_app_id}}",
		nested: [{ user_id: "{{vk_user_id}}", user_ids: "{{vk_user_id}},2" }],
		"{{vk_user_id}}": "{{vk_ref}} in {{vk_language}}",
		access_token: "{{local_access_token}}",
	};
	const resolved = resolveLaunch(params, {
		vk_app_id: "42",
		vk_user_id: "7",
		vk_ref: "{{vk_app_id}}",
		vk_language: "ru",
	});
	expect(resolved.missing).toEqual([]);
	expect(resolved.params).toEqual({
		app_id: 42,
		nested: [{ user_id: 7, user_ids: "7,2" }],
		"{{vk_user_id}}": "{{vk_app_id}} in ru",
		access_token: "{{local_access_token}}",
	});
	expect(params.app_id).toBe("{{vk_app_id}}");
});

test("credentials and arbitrary query keys cannot be expanded", () => {
	const result = resolveLaunch(
		{ x: "{{sign}} {{vk_access_token}} {{vk_custom}} {{vk_group_id}}" },
		{ sign: "private", vk_access_token: "private", vk_custom: "private" },
	);
	expect(result.missing).toEqual(["vk_access_token", "vk_custom", "vk_group_id"]);
	expect(JSON.stringify(result.params)).not.toContain("private");
});

test("completes a launch variable inside a string and accepts a numeric ID placeholder", () => {
	const schema = methodSchema("VKWebAppGetUserInfo")!;
	const text = '{"user_id":"{{vk_us"}';
	const item = completions(schema, text, text.indexOf('us"') + 2)[0]!;
	const next = text.slice(0, item.from) + item.insert + text.slice(item.to);
	expect(next).toBe('{"user_id":"{{vk_user_id}}"}');
	expect(schemaHelp(schema, next, false).warning).toBeUndefined();
});
