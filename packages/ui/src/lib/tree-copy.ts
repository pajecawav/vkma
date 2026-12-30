import { redactPayload } from "@vkma.dev/protocol";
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

// Redact before selecting: a leaf alone has lost the sensitive key or
// StorageGet sibling that determines whether its value may be copied.
export function propertyText(
	root: unknown,
	path: TreePath,
	copyValues?: Readonly<Record<string, string>>,
) {
	// A direct auth result can offer a returned token for copying at the root only.
	const [key] = path;
	if (
		copyValues &&
		path.length === 1 &&
		typeof key === "string" &&
		Object.hasOwn(copyValues, key)
	) {
		return copyValues[key]!;
	}
	let value = redactPayload(root, "clipboard");
	for (const key of path) {
		if (!value || typeof value !== "object" || !Object.hasOwn(value, key)) {
			return "[redacted]";
		}
		value = (value as Record<string, unknown>)[key];
	}
	return typeof value === "string" ? value : formatJson(value);
}
