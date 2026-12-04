/**
 * The frame collector, the extension's counterpart of the devtools inject
 * collector, running in the ISOLATED world of every mini app frame. Two
 * capture modes (see CaptureMode in @vkma.dev/protocol):
 *
 * - direct: the page runs `@vkma.dev/bridge`; the MAIN-world relay
 *   forwards its tap (live plus a ring catch-up, request-paired) and executes ride
 *   the app's own bridge instance through the relay.
 * - spy: a foreign bridge (`@vkontakte/vk-bridge` in prod or third-party
 *   apps). A second `@vkma.dev/bridge` instance lives here in the
 *   isolated world: `message` events reach listeners of every world, so
 *   it sees everything the host sends INTO the frame; the app's outgoing
 *   requests are sniffed in the frame they are posted to (below). Execute
 *   sends through this own instance with a reserved request_id prefix.
 *
 * Besides collecting, every frame but the top sniffs: vk-bridge's web
 * transport posts to `window.parent`, so an app's requests surface in
 * their DIRECT parent, where the `message` event fires in this isolated
 * world too. On vk.com that is the top frame, whose host script listens
 * for itself; on OK the game sits one level down and nothing of it would
 * reach the top otherwise. See frame/sniff.ts.
 */
import { createTap, createVKBridge } from "@vkma.dev/bridge";
import { EXEC_TIMEOUT_MS, isLaunchParamKey, type ClientInfo } from "@vkma.dev/protocol";
import {
	RELAY_CHANNEL,
	type TapEvent,
	relayEventMessageSchema,
	relayHelloMessageSchema,
	relaySendResultSchema,
} from "@vkma.dev/protocol/schemas";
import { createClient, type WERPClient } from "werpc";
import { isRelaySource } from "../shared/relay-source.ts";
import { SniffUplink, childEnvelopeListener } from "./sniff.ts";

const FLUSH_MS = 250;
const HEARTBEAT_MS = 5_000;
const EXT_REQUEST_ID_PREFIX = "__vkma_ext_";

const params = new URLSearchParams(window.location.search);
const framed = window !== window.top;
const looksLikeMiniApp =
	params.has("sign") ||
	params.has("vk_app_id") ||
	params.has("vk_platform") ||
	// legacy games: the pre-vk_ era launches by api_id (often sign-less)
	params.has("api_id");

if (framed && looksLikeMiniApp) {
	void main();
}

/** The collector's werpc client, made on first use. */
let client: WERPClient | undefined;
function getClient(): WERPClient {
	client ??= createClient({ clientName: "frame", scopeToTab: true });
	return client;
}

// The top frame is listened to by the host script itself; every frame
// below reports what its children post into it. Its client is separate
// and short-fused: on a tab with no host (not a VK page) a delivery must
// fail fast for the uplink to move on.
if (framed) {
	let sniffer: WERPClient | undefined;
	const uplink = new SniffUplink(batch => {
		sniffer ??= createClient({ clientName: "sniff", scopeToTab: true, timeoutMs: 5_000 });
		return sniffer.vkma.sniffed.mutate({ envelopes: batch });
	});
	window.addEventListener(
		"message",
		childEnvelopeListener(window, sniffed => {
			uplink.push(sniffed);
		}),
	);
}

function launchParams(): Record<string, string> {
	const collected: Record<string, string> = {};
	for (const [key, value] of params) {
		if (isLaunchParamKey(key)) {
			collected[key] = value;
		}
	}
	return collected;
}

function mintId(prefix: string): string {
	return (
		globalThis.crypto?.randomUUID?.() ??
		`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
	);
}

async function main(): Promise<void> {
	const startedAt = Date.now();
	// Page-load identity: the extension's history is per page load anyway,
	// and persisting across reloads would collide between same-origin
	// sibling frames (they share the tab's sessionStorage for the origin).
	const clientId = mintId("x");
	const sessionId = mintId("s");

	// The spy-mode bridge instance: its own tap with no ring (we subscribe
	// at creation, so live delivery is all it needs), request ids
	// namespaced so the host sniffer can tell the collector's sends from
	// the app's.
	const bridge = createVKBridge("vkma-devtools-extension", {
		tap: createTap(0),
		requestId: { generator: sequence => `${EXT_REQUEST_ID_PREFIX}${sequence}` },
	});

	let mode: "direct" | "spy" = "spy";
	let webFrameId: string | undefined;

	// The host assigns the frame id over VKWebAppSettings; our bridge
	// caches it for its own sends, but never reports it; grab it raw so the
	// host can join sniffed envelopes to this collector.
	window.addEventListener("message", event => {
		const data = event.data as { type?: unknown; frameId?: unknown } | undefined;
		if (
			data?.type === "VKWebAppSettings" &&
			typeof data.frameId === "string" &&
			data.frameId !== webFrameId
		) {
			webFrameId = data.frameId;
			// The host learns the id from hello alone: without this, the
			// first heartbeat (5s) would be the earliest a send could be
			// joined to this collector by it.
			void hello().catch(() => {});
		}
	});

	const client = getClient();

	// ---------------------------------------------------------------- relay

	const pendingSends = new Map<
		number,
		{
			timer: ReturnType<typeof setTimeout>;
			settle: (report: { ok: boolean; payload?: unknown }) => void;
		}
	>();
	let nextRelayExecId = 0;
	let queue: TapEvent[] = [];

	window.addEventListener("message", event => {
		if (!isRelaySource(event)) {
			return;
		}
		const data: unknown = event.data;
		if (typeof data !== "object" || data === null) {
			return;
		}
		const channel = (data as { channel?: unknown }).channel;
		if (channel !== RELAY_CHANNEL) {
			return;
		}
		const kind = (data as { kind?: unknown }).kind;

		if (kind === "hello") {
			const parsed = relayHelloMessageSchema.safeParse(data);
			if (parsed.success && parsed.data.found && mode !== "direct") {
				mode = "direct";
				// The direct tap is authoritative from here on; re-register so
				// the store stops double-counting sniffed envelopes.
				void hello().catch(() => {});
			}
			return;
		}
		if (kind === "event") {
			const parsed = relayEventMessageSchema.safeParse(data);
			if (parsed.success && mode === "direct") {
				queue.push(parsed.data.event);
			}
			return;
		}
		if (kind === "send-result") {
			const parsed = relaySendResultSchema.safeParse(data);
			const settle = parsed.success ? pendingSends.get(parsed.data.execId) : undefined;
			if (parsed.success && settle) {
				pendingSends.delete(parsed.data.execId);
				clearTimeout(settle.timer);
				settle.settle({ ok: parsed.data.ok, payload: parsed.data.payload });
			}
		}
	});

	// ----------------------------------------------------------------- host

	function clientInfo(): ClientInfo {
		return {
			clientId,
			sessionId,
			connectedAt: startedAt,
			lastSeenAt: Date.now(),
			ua: navigator.userAgent,
			url: window.location.href,
			platform: params.get("vk_platform") === "mobile_web" ? "mobile-web" : "iframe",
			bridge: mode === "direct",
			appId: params.get("vk_app_id") ?? params.get("api_id") ?? undefined,
			launchParams: launchParams(),
		};
	}

	async function hello(): Promise<void> {
		await client.vkma.hello.mutate({
			info: clientInfo(),
			webFrameId,
			origin: window.location.origin,
		});
	}

	function flush(): void {
		if (queue.length === 0) {
			return;
		}
		const events = queue;
		queue = [];
		void client.vkma.push.mutate({ clientId, events }).catch(() => {
			// the host died with the page, so nothing to recover into
		});
	}

	// Spy mode: our own instance's tap sees host → app traffic; in direct
	// mode the relay's stream replaces it (the tap would duplicate).
	bridge.tap.subscribe(event => {
		if (mode === "spy") {
			queue.push(event);
		}
	});

	// The reverse locate: a click inside THIS frame is the user pointing
	// at it, so panels flash the matching client card. Capture + passive in
	// the isolated world: the page cannot block it and nothing changes
	// for the app. Throttled: one tiny mutation per burst of clicks.
	let lastFocusSentAt = 0;
	document.addEventListener(
		"pointerdown",
		() => {
			const now = Date.now();
			if (now - lastFocusSentAt < 400) {
				return;
			}
			lastFocusSentAt = now;
			void client.vkma.frameActivated.mutate({ clientId }).catch(() => {});
		},
		{ capture: true, passive: true },
	);

	// Executes arrive as subscription pushes routed by clientId: direct
	// sends go through the relay (the app's own instance), spy sends
	// through ours.
	client.vkma.executeRequests.subscribe(undefined, {
		onData: request => {
			if (request.clientId !== clientId) {
				return;
			}
			const report = (ok: boolean, payload: unknown) => {
				void client.vkma.execResult
					.mutate({ execId: request.execId, clientId, ok, payload })
					.catch(() => {});
			};
			if (mode === "direct") {
				const execId = ++nextRelayExecId;
				pendingSends.set(execId, {
					timer: setTimeout(() => pendingSends.delete(execId), EXEC_TIMEOUT_MS),
					settle: result => report(result.ok, result.payload),
				});
				// oxlint-disable-next-line unicorn/require-post-message-target-origin
				window.postMessage(
					{
						channel: RELAY_CHANNEL,
						kind: "send",
						execId,
						name: request.name,
						params: request.params,
					},
					"*",
				);
				return;
			}
			bridge
				.send(request.name as never, request.params as never, { timeout: EXEC_TIMEOUT_MS })
				.then(
					payload => report(true, payload),
					(error: unknown) =>
						report(
							false,
							error instanceof Error
								? { name: error.name, message: error.message }
								: error,
						),
				);
		},
	});

	// A host-less tab (a mini app embedded in a third-party page, the
	// documented v1 gap) answers nothing: the hello times out, the
	// heartbeat keeps retrying. Setup continues either way.
	await hello().catch(() => {});
	flush();

	setInterval(() => {
		void hello().catch(() => {});
	}, HEARTBEAT_MS);
	setInterval(flush, FLUSH_MS);

	// Chrome throttles background-tab timers; on focus, say hello right
	// away so the registry flips back online immediately.
	document.addEventListener("visibilitychange", () => {
		if (document.visibilityState === "visible") {
			void hello().catch(() => {});
			flush();
		}
	});
}
