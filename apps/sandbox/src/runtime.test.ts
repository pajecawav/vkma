// @vitest-environment happy-dom
import bridge, { bridgeTap } from "@vkma.dev/bridge";
import { redactPayload } from "@vkma.dev/protocol";
import { afterEach, expect, test, vi } from "vitest";
import { bootstrapInspector, inspectorUrl } from "./inspector";
import { loadRemote } from "./presets";
import {
	filterEntries,
	groupEvents,
	serviceParams,
	sendRequest,
	replayCall,
	recentCall,
} from "./runtime";

test("recent requests restore the editor template while replay uses the resolved wire params", async () => {
	const name = "VKWebAppCallAPIMethod";
	const call = (user_id: string | number, access_token: string) => ({
		name,
		params: { method: "users.get", params: { user_id, access_token } },
	});
	const template = call("{{vk_user_id}}", "{{access_token}}");
	const controller = new AbortController();
	const pending = sendRequest(call(51, "session-only"), controller.signal, template);
	controller.abort();
	await pending.catch(() => {});
	const event = bridgeTap.drain().findLast(row => row.kind === "send" && row.name === name)!;
	expect(recentCall(event)).toEqual(template);
	expect(replayCall(event)).toEqual(call(51, "{{access_token}}"));
	expect(JSON.stringify(event)).not.toContain("{{vk_user_id}}");
});

afterEach(() => {
	vi.restoreAllMocks();
});

test("two same-name calls resolving in reverse keep their own responses and host events", () => {
	const method = { kind: "send", name: "Custom", direction: "out", ts: 10 } as const;
	const response = { kind: "response", name: "CustomResult", direction: "in", ts: 20 } as const;
	const entries = groupEvents([
		{ ...method, id: 1 },
		{ ...method, id: 2 },
		{ ...response, id: 3, reqId: 2, ok: true },
		{ kind: "event", name: "VKWebAppViewRestore", id: 4, direction: "in", ts: 21 },
		{ ...response, id: 5, reqId: 1, ok: false },
	]);
	expect(entries.map(({ head, reply }) => [head.id, reply?.id])).toEqual([
		[4, undefined],
		[2, 3],
		[1, 5],
	]);
});

test("a router echo is internal but a manual SetLocation and its echo stay visible", () => {
	const send = { kind: "send", name: "VKWebAppSetLocation", direction: "out", ts: 10 } as const;
	const payload = { location: "?path=%2Flibrary" };
	const echo = {
		kind: "event",
		name: "VKWebAppChangeFragment",
		direction: "in",
		payload,
		ts: 12,
	} as const;
	const entries = groupEvents([
		{ ...send, id: 1, payload: { ...payload, ...serviceParams() } },
		{ ...echo, id: 2 },
		{ ...send, id: 3, payload },
		{ ...echo, id: 4 },
	]);
	expect(entries.filter(row => !row.internal).map(row => row.head.id)).toEqual([4, 3]);
});

test("searches paired payloads without matching credentials or treating events as unanswered", () => {
	const method = { kind: "send", name: "Custom", direction: "out", ts: 10 } as const;
	const entries = groupEvents([
		{ ...method, id: 1, payload: { params: { user_ids: "123", access_token: "private" } } },
		{ ...method, id: 2 },
		{ kind: "event", direction: "in", name: "Update", ts: 11, id: 3 },
		{
			kind: "response",
			direction: "in",
			name: "Failed",
			ts: 12,
			id: 4,
			reqId: 1,
			ok: false,
			payload: { error_data: { reason: "Denied" } },
		},
	]);
	expect(filterEntries(entries, "all", "unanswered", "").map(row => row.head.id)).toEqual([2]);
	expect(filterEntries(entries, "requests", "error", "denied").map(row => row.head.id)).toEqual([
		1,
	]);
	expect(filterEntries(entries, "all", undefined, "123")).toHaveLength(1);
	expect(filterEntries(entries, "all", undefined, "private")).toHaveLength(0);
});

test("the WebView clipboard fallback cannot re-export a copied token or turn it into a replay link", () => {
	const payload = { text: "copied-secret", ...serviceParams() };
	const entries = groupEvents([
		{ kind: "send", id: 12, name: "VKWebAppCopyText", direction: "out", ts: 1, payload },
	]);
	expect(replayCall(entries[0].head)).toBeUndefined();
	expect(filterEntries(entries, "all", undefined, "copied-secret")).toEqual([]);
	expect(JSON.stringify(redactPayload(entries, "clipboard"))).not.toContain("copied-secret");
	expect(payload.text).toBe("copied-secret");
});

test("preset discovery never reads unrelated storage values and tolerates malformed records", async () => {
	const key = "vkma_sandbox_v1_valid";
	const other = "vkma_sandbox_v1_corrupt";
	const call = { name: "Custom", title: "Test", params: { x: 1 } };
	const send = vi
		.spyOn(bridge, "send")
		.mockResolvedValueOnce({ keys: ["token", key, other] })
		.mockResolvedValueOnce({
			keys: [
				{ key: other, value: "{" },
				{ key, value: JSON.stringify(call) },
			],
		});
	expect(await loadRemote()).toEqual([{ key, ...call }]);
	expect(send).toHaveBeenLastCalledWith(
		"VKWebAppStorageGet",
		expect.objectContaining({ keys: [key, other] }),
		expect.anything(),
	);
});

test("a fresh Inspector link cannot attach a remote panel before local approval", async () => {
	location.hash = `#id=vkma-inspect-example&k=${"B".repeat(110)}`;
	expect(await bootstrapInspector()).toBe("confirm");
	expect(document.querySelector("script")).toBeNull();
});

test("the approved bootstrap waits for script execution and pins the exact panel and app", async () => {
	const fragment = `id=vkma-inspect-example&k=${"A".repeat(120)}`;
	const url = inspectorUrl(fragment);
	history.replaceState(null, "", `/?vk_app_id=12#${fragment}&call=v1.example`);
	sessionStorage.setItem("vkma.sandbox.inspector", JSON.stringify(["12", null, url]));
	const append = vi.spyOn(document.head, "append").mockImplementation(() => {});
	const ready = bootstrapInspector();
	const script = append.mock.calls[0][0];
	if (!(script instanceof HTMLScriptElement)) {
		throw new Error("Missing collector script");
	}
	expect(script.src).toBe(url);
	script.dispatchEvent(new Event("load"));
	expect(await ready).toBe("loaded");
	history.replaceState(null, "", `/?vk_app_id=13#${fragment}`);
	expect(await bootstrapInspector()).toBe("confirm");
	expect(append).toHaveBeenCalledTimes(1);
});
