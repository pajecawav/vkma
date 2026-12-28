import { API_VERSION } from "@vkma.dev/api-schema";
import { redactPayload } from "@vkma.dev/protocol";
import { requestCode } from "./format.ts";
export { API_VERSION };

export interface Call {
	name: string;
	params: Record<string, unknown>;
}

export const sandboxAppId = "55000000";
export const apiMethod = "VKWebAppCallAPIMethod";
export const authMethod = "VKWebAppGetAuthToken";
export const tokenSlot = "{{access_token}}";

export function apiStub(method = "", access_token = "") {
	return { method, params: { access_token, v: API_VERSION } };
}

export function apiParams(call?: Call) {
	return call?.name === apiMethod && isObject(call.params["params"])
		? call.params["params"]
		: undefined;
}

export function withToken(call: Call, token: string): Call {
	const params = apiParams(call);
	return params
		? { ...call, params: { ...call.params, params: { ...params, access_token: token } } }
		: call;
}

export function callCode(call: Call, appId: number, scope?: string) {
	const params = apiParams(call);
	if (scope === undefined || params?.["access_token"] !== tokenSlot) {
		return requestCode(call.name, call.params);
	}
	const auth = requestCode(authMethod, { app_id: appId, scope });
	const { access_token: _, ...publicParams } = params;
	const args = JSON.stringify(
		redactPayload({ ...call.params, params: publicParams }, "clipboard"),
		null,
		2,
	);
	return `const { access_token } = ${auth}\nconst args = ${args};\nawait bridge.send("${apiMethod}", { ...args, params: { ...args.params, access_token } });`;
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
	if (params && (params["access_token"] === tokenSlot || params["access_token"] === "")) {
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

/** Replaying a captured send must never turn its wire token into draft text. */
export function replayRequest(name: string, payload: unknown) {
	const call = parseCall(name, payload ?? {});
	return apiParams(call)?.["access_token"] ? withToken(call, tokenSlot) : call;
}

export function sandboxLink(name: string, payload: unknown) {
	try {
		const call = replayRequest(name, payload);
		const encoded = isShareable(call) && encodeCall(call);
		return encoded ? `https://vk.ru/app${sandboxAppId}#call=${encoded}` : undefined;
	} catch {
		return undefined;
	}
}
