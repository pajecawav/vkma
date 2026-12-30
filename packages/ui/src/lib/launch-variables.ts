// Explicitly public fields only. A link must not be able to turn sign,
// access_token or an arbitrary query parameter into an outgoing payload.
export const launchKeys = [
	"vk_user_id",
	"vk_app_id",
	"vk_group_id",
	"vk_language",
	"vk_platform",
	"vk_client",
	"vk_ref",
	"vk_viewer_group_role",
	"vk_ok_user_id",
	"vk_ok_app_id",
	"vk_ok_ref",
	"vk_original_vk_id",
	"vk_is_app_user",
	"vk_is_favorite",
	"vk_are_notifications_enabled",
	"vk_are_pushes_enabled",
	"vk_ts",
];

const variable = /\{\{(vk_\w+)\}\}/g;
const idField = /(?:^|_)id$/;

export function isIdVariable(value: unknown, field: string) {
	return typeof value === "string" && idField.test(field) && /^\{\{vk_\w+_id\}\}$/.test(value);
}

// Generate expressions only from the same public keys as resolveLaunch.
// Everything supplied by the editor (even inside a mixed string) stays quoted.
export function launchCode(params: unknown) {
	const keys = new Set<string>();
	function print(value: unknown, field: string, indent: string): string {
		const next = indent + "  ";
		if (value && typeof value === "object") {
			const array = Array.isArray(value);
			const items = Object.entries(value).map(([key, item]) => {
				const name = key === "__proto__" ? '["__proto__"]' : JSON.stringify(key);
				return next + (array ? "" : `${name}: `) + print(item, array ? field : key, next);
			});
			const body = items.length ? `\n${items.join(",\n")}\n${indent}` : "";
			return array ? `[${body}]` : `{${body}}`;
		}
		if (typeof value !== "string") {
			return JSON.stringify(value);
		}
		let offset = 0;
		const parts: string[] = [];
		for (const match of value.matchAll(variable)) {
			const key = match[1]!;
			if (!launchKeys.includes(key)) {
				continue;
			}
			keys.add(key);
			if (isIdVariable(value, field)) {
				return `/^\\d+$/.test(${key}) && Number.isSafeInteger(Number(${key})) ? Number(${key}) : ${key}`;
			}
			if (match.index > offset) {
				parts.push(JSON.stringify(value.slice(offset, match.index)));
			}
			parts.push(key);
			offset = match.index + match[0].length;
		}
		if (!parts.length || offset < value.length) {
			parts.push(JSON.stringify(value.slice(offset)));
		}
		return parts.join(" + ");
	}
	const args = print(params, "", "");
	if (!keys.size) {
		return { setup: "", args };
	}
	const setup = ["const launch = new URLSearchParams(location.search);"];
	for (const key of keys) {
		setup.push(
			`const ${key} = launch.get("${key}");`,
			`if (!${key}) throw new Error("Missing launch parameter: ${key}");`,
		);
	}
	return { setup: setup.join("\n") + "\n", args };
}

export function resolveLaunch(
	params: Record<string, unknown>,
	launch: Record<string, string> = {},
) {
	const missing = new Set<string>();
	let used = false;
	function resolve(value: unknown, field: string, depth: number): unknown {
		if (depth > 128) {
			missing.add("…");
			return value;
		}
		if (Array.isArray(value)) {
			return value.map(item => resolve(item, field, depth + 1));
		}
		if (value && typeof value === "object") {
			return Object.fromEntries(
				Object.entries(value).map(([key, item]) => [key, resolve(item, key, depth + 1)]),
			);
		}
		if (typeof value !== "string") {
			return value;
		}
		const text = value.replace(variable, (match: string, key: string) => {
			used = true;
			const replacement =
				launchKeys.includes(key) && Object.hasOwn(launch, key) ? launch[key] : undefined;
			if (!replacement) {
				missing.add(key);
				return match;
			}
			return replacement;
		});
		// A whole app_id/user_id/group_id is numeric. A list, URL, message
		// or embedded ID remains text. Never interpolate an inserted value again.
		return isIdVariable(value, field) &&
			/^\d+$/.test(text) &&
			Number.isSafeInteger(Number(text))
			? Number(text)
			: text;
	}
	const resolved = resolve(params, "", 0) as Record<string, unknown>;
	return { params: used ? resolved : params, used, missing: [...missing] };
}
