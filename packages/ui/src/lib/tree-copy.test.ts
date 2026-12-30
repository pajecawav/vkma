import { expect, test } from "vitest";
import { propertyPath, propertyText } from "./tree-copy.ts";

test("paths distinguish array indices, numeric keys and escaped names", () => {
	expect(propertyPath(["response", "items", 0, "id"])).toBe("response.items[0].id");
	expect(propertyPath(["a.b", "0", 'a"b'])).toBe('["a.b"]["0"]["a\\"b"]');
});

test("manual copy returns the displayed field or subtree, without rewriting the value", () => {
	const root = [
		{ key: "access_token", value: "hidden" },
		{ key: "theme", value: "dark" },
		{ secret: { nested: "hidden" } },
	];
	expect(propertyText(root, [0, "value"])).toBe("hidden");
	expect(propertyText(root, [1, "value"])).toBe("dark");
	expect(propertyText(root, [2, "secret", "nested"])).toBe("hidden");
	expect(JSON.parse(propertyText(root, [0]))).toEqual(root[0]);
	expect(propertyText({ access_token: "[redacted]" }, ["access_token"])).toBe("[redacted]");
});
