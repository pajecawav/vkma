import { redactPayload } from "@vkma.dev/protocol";

export interface Call {
	name: string;
	params: Record<string, unknown>;
}

export const initialCall: Call = { name: "VKWebAppStorageGet", params: { keys: ["theme"] } };
export const apiMethod = "VKWebAppCallAPIMethod";
export const authMethod = "VKWebAppGetAuthToken";
export const tokenSlot = "{{access_token}}";

export function apiParams(call?: Call) {
	return call?.name === apiMethod && isObject(call.params.params)
		? call.params.params
		: undefined;
}

export function withToken(call: Call, token: string): Call {
	const params = apiParams(call);
	return params
		? { ...call, params: { ...call.params, params: { ...params, access_token: token } } }
		: call;
}

export function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseCall(name: unknown, params: unknown): Call {
	if (typeof name !== "string" || !name.trim() || /\s/.test(name.trim())) {
		throw new Error("Укажите имя метода без пробелов");
	}
	if (!isObject(params)) {
		throw new Error("Параметры должны быть JSON-объектом");
	}
	// Each execution gets a fresh id from the bridge, including replays from the tap.
	const { request_id: _, ...rest } = params;
	return { name: name.trim(), params: rest };
}

export function isShareable(call: Call) {
	// Only the documented empty slot and our literal placeholder are public.
	const params = apiParams(call);
	if (params && (params.access_token === tokenSlot || params.access_token === "")) {
		const { access_token: _, ...rest } = params;
		call = { ...call, params: { ...call.params, params: rest } };
	}
	return JSON.stringify(redactPayload(call, "clipboard")) === JSON.stringify(call);
}

export function encodeCall(call: Call): string {
	const bytes = new TextEncoder().encode(JSON.stringify(call));
	if (bytes.length > 6000) {
		return "";
	}
	return (
		"v1." +
		btoa(String.fromCharCode(...bytes))
			.replaceAll("+", "-")
			.replaceAll("/", "_")
			.replace(/=+$/, "")
	);
}

/** Both formats fill the editor. Neither is an instruction to send. */
export function decodeCall(hash: string): Call | undefined {
	const fragment = hash.replace(/^#\??/, "");
	if (fragment.startsWith("/")) {
		const legacy: unknown = JSON.parse(decodeURIComponent(atob(fragment.slice(1))));
		if (!isObject(legacy) || typeof legacy.ev_d_inp !== "string") {
			throw new Error("Некорректная ссылка VKMA Test Tool");
		}
		return parseCall(legacy.ev_inp, JSON.parse(legacy.ev_d_inp || "{}"));
	}
	const encoded = new URLSearchParams(fragment).get("call");
	if (encoded === null) {
		return;
	}
	if (!encoded.startsWith("v1.") || encoded.length > 8003) {
		throw new Error("Неизвестный формат ссылки");
	}
	const data = atob(encoded.slice(3).replaceAll("-", "+").replaceAll("_", "/"));
	const value: unknown = JSON.parse(
		new TextDecoder().decode(Uint8Array.from(data, c => c.charCodeAt(0))),
	);
	if (!isObject(value)) {
		throw new Error("Некорректная ссылка");
	}
	return parseCall(value.name, value.params);
}

export function withCall(hash: string, encoded: string) {
	const fragment = hash.replace(/^#\??/, "");
	const params = new URLSearchParams(fragment.startsWith("/") ? "" : fragment);
	if (encoded) {
		params.set("call", encoded);
	} else {
		params.delete("call");
	}
	return params.toString();
}
