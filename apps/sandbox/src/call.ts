import { isObject, parseCall, type Call } from "@vkma.dev/ui/sandbox-call";
export * from "@vkma.dev/ui/sandbox-call";

export const initialCall: Call = { name: "VKWebAppStorageGet", params: { keys: ["theme"] } };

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
