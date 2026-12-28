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
