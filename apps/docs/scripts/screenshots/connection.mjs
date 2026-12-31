// Only the screenshot build imports this module in place of live connections.
// Keep dates, page IDs and data fixed. Never connect to a real account.
const now = Date.now();
const extension = location.search.includes("tab=");

function client(clientId, platform, vkPlatform) {
	return {
		clientId,
		sessionId: clientId,
		platform,
		online: true,
		bridge: true,
		connectedAt: now - 124000,
		url: "https://game.example.org/",
		ua: platform === "android" ? "VK Android · WebView" : "Chrome · Linux",
		launchParams: {
			vk_app_id: "123456",
			vk_platform: vkPlatform,
			vk_language: "ru",
			vk_is_app_user: "1",
			sign: "demo",
		},
	};
}

const phone = client("ba317e4c", "android", "mobile_android");
const desktop = client("4c86b102", "iframe", "desktop_web");
const clients = extension ? [desktop] : [phone, desktop];
const { clientId } = clients[0];
const record = value => ({ keys: [{ key: "diamond_best", value }] });
function timeline(rows) {
	return rows.map(([delay, name, payload, reqId, source = clientId], index) => ({
		clientId: source,
		runId: "demo",
		seq: index + 1,
		id: index + 1,
		ts: now - 12000 + delay,
		name,
		payload,
		kind: reqId ? "response" : "send",
		direction: reqId ? "in" : "out",
		reqId,
		ok: reqId ? true : undefined,
	}));
}
const events = timeline([
	[0, "VKWebAppInit", {}],
	[21, "VKWebAppInitResult", { result: true }, 1],
	[24, "VKWebAppStorageGet", { keys: ["diamond_best"] }],
	[83, "VKWebAppStorageGetResult", record("42"), 3],
	[10260, "VKWebAppStorageSet", { key: "diamond_best", value: "48" }],
	[10302, "VKWebAppStorageSetResult", { result: true }, 5],
]);

export function useVkma() {
	return {
		status: "connected",
		events,
		clients,
		execute: async () => ({ status: "ok", payload: record("48") }),
	};
}

export { useVkma as useVkmaExtension, useVkma as useVkmaAllTabs };

// Inspector creates its peer before React mounts. Substitute the runtime
// at build time as well as the hook, so no peer can contact the broker.
export function createInspectRuntime() {
	const ios = {
		...client("ab094e2a", "ios", "mobile_iphone"),
		ua: "VK iOS · WKWebView",
		connectedAt: now - 48000,
		appId: 123456,
	};
	const version = { platform: "android", version: "8.120" };
	return {
		status: "connected",
		approvals: [],
		trusted: [],
		scriptUrl: "/inspector.js",
		clients: [{ ...phone, appId: 123456, canRevokeAccess: true }, ios],
		events: timeline([
			[0, "VKWebAppInit", {}],
			[19, "VKWebAppInitResult", { result: true }, 1],
			[32, "VKWebAppStorageGet", { keys: ["diamond_best"] }],
			[84, "VKWebAppStorageGetResult", record("48"), 3],
			[4530, "VKWebAppInit", {}, undefined, ios.clientId],
			[4543, "VKWebAppInitResult", { result: true }, 5, ios.clientId],
			[8510, "VKWebAppGetClientVersion", {}],
			[8527, "VKWebAppGetClientVersionResult", version, 7],
		]),
		execute: async target => ({
			status: "ok",
			payload: target === ios.clientId ? { platform: "ios", version: "8.121" } : version,
		}),
	};
}

export function useInspect(runtime) {
	return runtime;
}
