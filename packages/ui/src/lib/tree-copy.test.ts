import { expect, test } from "vitest";
import { propertyPath, propertyText } from "./tree-copy.ts";

test("paths distinguish array indices, numeric keys and escaped names", () => {
	expect(propertyPath(["response", "items", 0, "id"])).toBe("response.items[0].id");
	expect(propertyPath(["a.b", "0", 'a"b'])).toBe('["a.b"]["0"]["a\\"b"]');
});

test("copying a child retains the parent's masking context", () => {
	const root = [
		{ key: "access_token", value: "hidden" },
		{ key: "theme", value: "dark" },
		{ secret: { nested: "hidden" } },
	];
	expect(propertyText(root, [0, "value"])).toBe("[redacted]");
	expect(propertyText(root, [1, "value"])).toBe("dark");
	expect(propertyText(root, [2, "secret", "nested"])).toBe("[redacted]");
	expect(propertyText(root, [0])).not.toContain("hidden");
});

test("explicit result copies apply only to the named top-level value", () => {
	const root = { access_token: "vk", nested: { access_token: "other" }, secret: "hidden" };
	const values = { access_token: "vk" };
	expect(propertyText(root, ["access_token"])).toBe("[redacted]");
	expect(propertyText(root, ["access_token"], values)).toBe("vk");
	expect(propertyText(root, ["nested", "access_token"], values)).toBe("[redacted]");
	expect(propertyText(root, ["secret"], values)).toBe("[redacted]");
});
