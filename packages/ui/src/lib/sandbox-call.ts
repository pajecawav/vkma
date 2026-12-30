import { API_VERSION } from "@vkma.dev/api-schema";
import { catalogue } from "@vkma.dev/bridge-schema/catalogue";
import { isServiceCopy, redactPayload } from "@vkma.dev/protocol";
import { requestCode } from "./format.ts";
import { launchCode } from "./launch-variables.ts";
import { propertyPath } from "./tree-copy.ts";
export { API_VERSION };
export { resolveLaunch } from "./launch-variables.ts";

export interface Call {
	name: string;
	params: Record<string, unknown>;
}

export const sandboxAppId = "55000000";
export const apiMethod = "VKWebAppCallAPIMethod";
export const okMethod = "OKWebAppCallAPIMethod";
export const authMethod = "VKWebAppGetAuthToken";
export const tokenSlot = "{{access_token}}";
export const localTokenSlot = "{{local_access_token}}";

export function bridgeDocs(name: string) {
	if (!Object.hasOwn(catalogue.props, name)) {
		return undefined;
	}
	return name === okMethod
		? "https://dev.vk.ru/ru/ok/development/api"
		: `https://dev.vk.ru/ru/bridge/${name}`;
}

export function apiDocs(call?: Call) {
	const method = call?.params["method"];
	if (
		(call?.name !== apiMethod && call?.name !== okMethod) ||
		typeof method !== "string" ||
		!/^[a-z]\w*(?:\.[a-z]\w*)+$/i.test(method)
	) {
		return undefined;
	}
	return {
		method,
		href: isLocal(call)
			? `https://apiok.ru/dev/methods/rest/${method.slice(0, method.lastIndexOf("."))}/${method}`
			: `https://dev.vk.ru/ru/method/${method}`,
	};
}

export function isLocal(call?: Call) {
	return (
		call?.name === okMethod ||
		(call?.name === apiMethod && call.params["use_local"] === true) ||
		(call?.name === authMethod && call.params["append_local"] === true)
	);
}

export function slotFor(call: Call) {
	return isLocal(call) ? localTokenSlot : tokenSlot;
}

export function hasTokenSlot(call?: Call) {
	const value = apiParams(call)?.["access_token"];
	return value === tokenSlot || value === localTokenSlot;
}

export function tokenRequest(appId: number, scope: string, local: boolean): Call {
	return {
		name: authMethod,
		params: { app_id: appId, scope, ...(local && { append_local: true }) },
	};
}

export interface ApiToken {
	local: boolean;
	value: string;
	scope: string;
	granted?: string;
	expiresAt?: number;
}

export function expired(token?: ApiToken) {
	return token?.expiresAt !== undefined && token.expiresAt <= Date.now();
}

// Only an explicit GetAuthToken call returns credentials to the editor.
// Acquiring one for CallAPIMethod is a session operation, not a token export.
export function authResponse(payload: unknown, acquire: boolean) {
	const data = redactPayload(payload, "clipboard");
	if (acquire || !isObject(data) || !isObject(payload)) {
		return { data };
	}
	const authTokens: Record<string, string> = {};
	for (const field of ["access_token", "local_access_token"]) {
		const value: unknown = Object.getOwnPropertyDescriptor(payload, field)?.value;
		if (typeof value === "string" && value) {
			authTokens[field] = value;
			data[field] = value;
		}
	}
	return { data, authTokens };
}

export function readToken(request: Call, data: unknown, appId: number): ApiToken | undefined {
	if (
		!appId ||
		request.name !== authMethod ||
		request.params["app_id"] !== appId ||
		!isObject(data)
	) {
		return;
	}
	const local = isLocal(request);
	const value = data[local ? "local_access_token" : "access_token"];
	if (typeof value === "string" && value) {
		const scope = request.params["scope"];
		const expires = data["expires"];
		return {
			local,
			value,
			scope: typeof scope === "string" ? scope : "",
			granted: typeof data["scope"] === "string" ? data["scope"] : undefined,
			expiresAt:
				typeof expires === "number" && expires > 0 && expires <= 8.64e12
					? expires * 1000
					: undefined,
		};
	}
	return undefined;
}

export function okStub(access_token = "") {
	return { use_local: true, method: "users.getCurrentUser", params: { access_token } };
}

export function attachToken(call: Call): Call {
	const slot = slotFor(call);
	if (apiParams(call)) {
		return withToken(call, slot);
	}
	return { name: apiMethod, params: isLocal(call) ? okStub(slot) : apiStub("users.get", slot) };
}

export function apiStub(method = "", access_token = "") {
	return { method, params: { access_token, v: API_VERSION } };
}

export function apiParams(call?: Call) {
	return (call?.name === apiMethod || call?.name === okMethod) && isObject(call.params["params"])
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
	if (!params || !hasTokenSlot(call)) {
		return requestCode(call.name, call.params);
	}
	const local = isLocal(call);
	// Scope is a literal from the token menu, never a launch template.
	const auth = JSON.stringify(tokenRequest(appId, scope ?? "", local).params, null, 2);
	const { access_token: _, ...publicParams } = params;
	const { setup, args } = launchCode({ ...call.params, params: publicParams });
	return `${setup}const { ${local ? "local_access_token: " : ""}access_token } = await bridge.send("${authMethod}", ${auth});\nconst args = ${args};\nawait bridge.send("${call.name}", { ...args, params: { ...args.params, access_token } });`;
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

export function blockedField(call: Call): string | undefined {
	// Only the documented empty slot and our literal placeholder are public.
	const params = apiParams(call);
	if (params && (hasTokenSlot(call) || params["access_token"] === "")) {
		const { access_token: _, ...rest } = params;
		call = { ...call, params: { ...call.params, params: rest } };
	}
	function changed(value: unknown, safe: unknown, path: string[]): string | undefined {
		if (value === safe) {
			return;
		}
		if (value && safe && typeof value === "object" && typeof safe === "object") {
			for (const key of Object.keys(value)) {
				const field = changed(
					Object.getOwnPropertyDescriptor(value, key)?.value,
					Object.getOwnPropertyDescriptor(safe, key)?.value,
					[...path, key],
				);
				if (field) {
					return field;
				}
			}
			return;
		}
		return propertyPath(path);
	}
	return changed(call, redactPayload(call, "share"), []);
}

export function isShareable(call: Call) {
	return blockedField(call) === undefined;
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
	if (name === "VKWebAppCopyText" && isObject(payload) && isServiceCopy(payload)) {
		throw new Error("Cannot replay a private clipboard operation");
	}
	const call = parseCall(name, payload ?? {});
	return apiParams(call)?.["access_token"] ? attachToken(call) : call;
}

export function replayActions(name: string, payload: unknown) {
	try {
		const call = replayRequest(name, payload);
		const paramsText = JSON.stringify(call.params, null, 2);
		const blocked = blockedField(call);
		const encoded = !blocked && encodeCall(call);
		return {
			name: call.name,
			paramsText,
			blocked,
			sandbox: encoded ? `https://vk.ru/app${sandboxAppId}#call=${encoded}` : undefined,
		};
	} catch {
		return undefined;
	}
}

export function sandboxLink(name: string, payload: unknown) {
	return replayActions(name, payload)?.sandbox;
}
