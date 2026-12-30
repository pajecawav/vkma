import { formatJson } from "./format.ts";

export type TreePath = readonly (string | number)[];

export function propertyPath(path: TreePath) {
	return path
		.map((key, index) =>
			typeof key === "string" && /^[a-z_$][\w$]*$/i.test(key)
				? (index ? "." : "") + key
				: `[${JSON.stringify(key)}]`,
		)
		.join("");
}

// The tree receives the display model, including any masking by the caller.
export function propertyText(value: unknown, path: TreePath) {
	for (const key of path) {
		if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) {
			return "[redacted]";
		}
		value = (value as Record<string, unknown>)[key];
	}
	return typeof value === "string" ? value : formatJson(value);
}
