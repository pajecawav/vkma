const permissionKey = "vkma.sandbox.inspector";

export function inspectorUrl(hash: string) {
	const params = new URLSearchParams(hash.replace(/^#\??/, ""));
	const id = params.get("id");
	const k = params.get("k");
	if (!id || !/^vkma-inspect-[\w-]{1,51}$/.test(id) || !k || !/^[\w-]{100,400}$/.test(k)) {
		return;
	}
	return `https://inspect.vkma.dev/inspector.js?${new URLSearchParams({ id, k })}`;
}

function scope(url: string) {
	const query = new URLSearchParams(location.search);
	return JSON.stringify([query.get("vk_app_id"), query.get("vk_user_id"), url]);
}

export function setInspector(source?: string, timedOut = false) {
	const hash = new URLSearchParams(location.hash.replace(/^#\??/, ""));
	hash.delete("id");
	hash.delete("k");
	hash.delete("inspector_timeout");
	if (source) {
		const url = new URL(source);
		const trusted = inspectorUrl(url.search.slice(1));
		if (!trusted || trusted !== source) {
			throw new Error("Скопируйте полную ссылку inspector.js с id и k");
		}
		sessionStorage.setItem(permissionKey, scope(source));
		url.searchParams.forEach((value, key) => hash.set(key, value));
	} else {
		try {
			sessionStorage.removeItem(permissionKey);
		} catch {
			// Storage access can be revoked while the script is loading.
		}
		if (timedOut) {
			hash.set("inspector_timeout", "1");
		}
	}
	history.replaceState(
		null,
		"",
		location.pathname + location.search + (hash.size ? `#?${hash}` : ""),
	);
	location.reload();
}

export type InspectorState = "off" | "invalid" | "confirm" | "loaded" | "error";

export async function bootstrapInspector(): Promise<InspectorState> {
	const url = inspectorUrl(location.hash);
	if (!url) {
		const params = new URLSearchParams(location.hash.replace(/^#\??/, ""));
		if (params.get("inspector_timeout") === "1") {
			params.delete("inspector_timeout");
			history.replaceState(
				history.state,
				"",
				location.pathname + location.search + (params.size ? `#?${params}` : ""),
			);
			return "error";
		}
		return location.hash.includes("vkma-inspect-") ? "invalid" : "off";
	}
	try {
		if (sessionStorage.getItem(permissionKey) !== scope(url)) {
			return "confirm";
		}
	} catch {
		return "error";
	}
	// Block only the app import, never the WebRTC handshake. On a stalled fetch
	// start a fresh document without the script so it can't execute late.
	return new Promise(resolve => {
		const script = document.createElement("script");
		script.src = url;
		const timer = setTimeout(() => setInspector(undefined, true), 5000);
		script.addEventListener("load", () => {
			clearTimeout(timer);
			resolve("loaded");
		});
		script.addEventListener("error", () => {
			clearTimeout(timer);
			resolve("error");
		});
		document.head.append(script);
	});
}
