import { captureInitiator, parseInitiator, type CallFrame } from "@vkma.dev/protocol";
import {
	FAB_POSITION_STORAGE_KEY,
	normalizeFabPosition,
	type FabPosition,
} from "@vkma.dev/ui/fab-position";
import { defineRpcFunction } from "devframe";
import { connectDevframe } from "devframe/client";
import {
	EXEC_TIMEOUT_MS,
	VKMA_RPC,
	isLaunchParamKey,
	type ClientInfo,
} from "../shared/protocol.ts";
import { Backlog } from "./backlog.ts";

/**
 * The inject collector: runs inside the mini app's page (loaded from
 * `/__vkma/inject.js` by the Vite plugin's `transformIndexHtml`). It finds
 * the app's bridge handle on `globalThis`, reports every tapped event to the
 * node side, answers execute requests routed to it, and mounts the FAB.
 */

interface TapEvent {
	id: number;
	ts: number;
	direction: "out" | "in";
	kind: "send" | "response" | "event";
	name: string;
	initiator?: CallFrame[];
	payload?: unknown;
	reqId?: number;
	ok?: boolean;
}

interface BridgeHandle {
	tap: {
		/** Live events only; the history is read with `drain`. */
		subscribe: (listener: (event: TapEvent) => void) => () => void;
		/** The last events emitted before the call, oldest first. */
		drain: () => TapEvent[];
	};
	send: (
		name: string,
		params?: Record<string, unknown>,
		options?: { timeout: number; signal?: AbortSignal },
	) => Promise<unknown>;
}

/**
 * The bridge module initializes `globalThis.__vkmaDevtoolsBridge` at import
 * time, but this script is dynamically inserted and may execute BEFORE the
 * app's module graph, so the handle can legitimately appear later. The
 * tap's ring covers anything sent before we subscribe.
 */
async function waitForBridge(timeoutMs = 10_000): Promise<BridgeHandle | undefined> {
	const started = Date.now();
	for (;;) {
		const handle = (
			globalThis as typeof globalThis & {
				__vkmaDevtoolsBridge?: BridgeHandle;
			}
		).__vkmaDevtoolsBridge;
		if (handle !== undefined) {
			return handle;
		}
		if (Date.now() - started > timeoutMs) {
			return undefined;
		}
		await new Promise(resolve => setTimeout(resolve, 50));
	}
}

/**
 * The panel base. The Vite plugin sets `globalThis.__VKMA_DEVTOOLS_BASE__`
 * right before loading this module; deriving it from `import.meta.url` is
 * unreliable in dev pipelines that inline modules as data: URLs.
 */
const base =
	(globalThis as typeof globalThis & { __VKMA_DEVTOOLS_BASE__?: string })
		.__VKMA_DEVTOOLS_BASE__ ?? "/__vkma/";

/**
 * Plugin options carried alongside the base (`__VKMA_DEVTOOLS_CONFIG__`,
 * omitted when capture is off and the FAB has no override). Values are untrusted page-reachable
 * JSON: everything flows through normalizers before use.
 */
const pluginConfig =
	(
		globalThis as typeof globalThis & {
			__VKMA_DEVTOOLS_CONFIG__?: { fabPosition?: unknown; initiator?: boolean };
		}
	).__VKMA_DEVTOOLS_CONFIG__ ?? {};

const CLIENT_ID_KEY = "vkma:clientId";
const RESUME_KEY = "vkma:devtools:resume-key";
const CLIENT_ID_CHANNEL = "vkma:client-ids";
const HEARTBEAT_MS = 5_000;
const FLUSH_MS = 250;
const CLAIM_WINDOW_MS = 180;
/** Heartbeats between client-id re-assertions (6 × 5s). */
const REASSERT_EVERY = 6;

function mintId(prefix: string): string {
	return (
		globalThis.crypto?.randomUUID?.() ??
		`${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
	);
}

function storeClientId(id: string): void {
	try {
		sessionStorage.setItem(CLIENT_ID_KEY, id);
	} catch {
		// storage denied, so the id just lives for this page load
	}
}

function getOrCreateClientId(): string {
	try {
		const existing = sessionStorage.getItem(CLIENT_ID_KEY);
		if (existing) {
			return existing;
		}
		const id = mintId("c");
		storeClientId(id);
		return id;
	} catch {
		return mintId("c");
	}
}

function collectLaunchParams(): Record<string, string> {
	const params: Record<string, string> = {};
	for (const [key, value] of new URLSearchParams(window.location.search)) {
		if (isLaunchParamKey(key)) {
			params[key] = value;
		}
	}
	return params;
}

let clientId = getOrCreateClientId();
let resumeKey = getResumeKey();

function getResumeKey(reset = false): string {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	const generated = [...bytes].map(byte => byte.toString(16).padStart(2, "0")).join("");
	try {
		const saved = reset ? null : sessionStorage.getItem(RESUME_KEY);
		if (saved !== null && /^[0-9a-f]{64}$/.test(saved)) {
			return saved;
		}
		sessionStorage.setItem(RESUME_KEY, generated);
	} catch {
		// In-memory only when storage is disabled.
	}
	return generated;
}
/** Fresh on every page load; the node side wipes this client's history
 * when it sees a new session for a known client. */
const sessionId = mintId("s");
const launchParams = collectLaunchParams();

interface IdMessage {
	type: "claim" | "taken";
	id: string;
	token: string;
}

let reassertIds: (() => void) | undefined;
let retintFab: (() => void) | undefined;

/**
 * sessionStorage survives reloads but is copied by "Duplicate Tab"
 * (middle-click on the reload button, among others), and two live tabs then
 * share one client id, interleaving their traffic into a single card and
 * wiping its history every heartbeat (their sessionIds alternate). This
 * BroadcastChannel handshake resolves that: a tab may keep its id only
 * while it is the one live tab holding it. The claimant yields: an
 * incumbent answers `taken` and the claiming tab mints a fresh id, so a
 * plain reload (nobody else holds the id) keeps its id. Tabs re-assert
 * their claim periodically, which also settles a duplicate whose twin was
 * timer-frozen at claim time.
 */
function watchClientIds(): (() => void) | undefined {
	if (typeof BroadcastChannel === "undefined") {
		return undefined;
	}
	const channel = new BroadcastChannel(CLIENT_ID_CHANNEL);
	const token = mintId("t");

	const regenerate = () => {
		clientId = mintId("c");
		resumeKey = getResumeKey(true);
		storeClientId(clientId);
		// the glyph color is derived from the id, so re-tint it too
		retintFab?.();
		// re-register right away so the next flush is not dropped as
		// traffic from an unknown client
		if (current !== undefined) {
			current.rpc.callEvent(VKMA_RPC.hello, clientInfo());
		}
	};

	const claim = () => {
		// BroadcastChannel.postMessage takes only the message, there is no
		// targetOrigin; the rule is a false positive here.
		// oxlint-disable-next-line unicorn/require-post-message-target-origin
		channel.postMessage({ type: "claim", id: clientId, token });
	};

	channel.addEventListener("message", (event: MessageEvent<IdMessage | undefined>) => {
		const message = event.data;
		if (!message) {
			return;
		}
		if (message.type === "claim") {
			// BroadcastChannel never echoes to its own poster, so a claim
			// carrying my token cannot happen, and a claim of my id by
			// another tab means the claimant yields, I keep it.
			if (message.token !== token && message.id === clientId) {
				// BroadcastChannel.postMessage takes only the message, there
				// is no targetOrigin; the rule is a false positive here.
				// oxlint-disable-next-line unicorn/require-post-message-target-origin
				channel.postMessage({ type: "taken", id: message.id, token: message.token });
			}
			return;
		}
		if (
			message.type === "taken" &&
			message.token === token && // addressed to my claim
			message.id === clientId
		) {
			// my claim lost: mint a fresh id and verify that one is unclaimed
			regenerate();
			claim();
		}
	});

	claim();
	return claim;
}

function detectPlatform(): ClientInfo["platform"] {
	const inFrame = window.self !== window.top;
	// vk_platform is the modern value; legacy games pass platform=mobile_*
	const mobile =
		launchParams["vk_platform"] === "mobile_web" ||
		(launchParams["platform"] ?? "").startsWith("mobile") ||
		/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
	// legacy games identify by api_id, not vk_app_id
	if (!launchParams["vk_app_id"] && !launchParams["api_id"] && !inFrame) {
		return "standalone";
	}
	if (mobile) {
		return "mobile-web";
	}
	if (inFrame) {
		return "iframe";
	}
	return "desktop-web";
}

const platform = detectPlatform();
let bridgeGlobal: BridgeHandle | undefined;

/** When this page load connected; stable across heartbeats, so the node
 * side sorts the registry (and shows "connected N ago") by it. */
const connectedAt = Date.now();

function clientInfo(): ClientInfo & { resumeKey: string } {
	const now = Date.now();
	return {
		clientId,
		sessionId,
		connectedAt,
		lastSeenAt: now,
		ua: navigator.userAgent,
		url: window.location.href,
		platform,
		bridge: bridgeGlobal !== undefined,
		appId: launchParams["vk_app_id"] ?? launchParams["api_id"],
		launchParams,
		resumeKey,
	};
}

type RpcClient = Awaited<ReturnType<typeof connectDevframe>>;

/** A `vkma`-scoped client: auto-prefixed ids, its own rpc surface. */
function scopeVkma(rpc: RpcClient) {
	return rpc.scope("vkma");
}
type ScopedClient = ReturnType<typeof scopeVkma>;

const clientExecute = defineRpcFunction({
	// bare name: the scope prefixes it to `vkma:client-execute`
	name: VKMA_RPC.clientExecute.slice("vkma:".length),
	type: "event",
	handler: (payload: {
		execId: number;
		clientId: string;
		name: string;
		params?: Record<string, unknown>;
	}) => {
		if (payload.clientId !== clientId) {
			return;
		}
		executeOnApp(payload);
	},
});

let current: ScopedClient | undefined;
let currentExecs: AbortController | undefined;
const queue = new Backlog<TapEvent>();
let reconnectDelay = 500;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

function flush(): void {
	if (current === undefined) {
		return;
	}
	const events = queue.drain();
	if (events.length > 0) {
		current.rpc.callEvent(VKMA_RPC.events, { clientId, events });
	}
}

function executeOnApp(payload: {
	execId: number;
	name: string;
	params?: Record<string, unknown>;
}): void {
	const connection = current;
	const targetId = clientId;
	const report = (ok: boolean, result: unknown) => {
		if (connection === undefined || connection !== current || targetId !== clientId) {
			return;
		}
		connection.rpc.callEvent(VKMA_RPC.execResult, {
			execId: payload.execId,
			clientId: targetId,
			ok,
			payload: result,
		});
	};
	if (!bridgeGlobal) {
		report(false, { error: "bridge not detected on this page" });
		return;
	}
	bridgeGlobal
		.send(payload.name, payload.params, {
			timeout: EXEC_TIMEOUT_MS,
			signal: currentExecs?.signal,
		})
		.then(
			result => report(true, result),
			(error: unknown) =>
				report(
					false,
					error instanceof Error ? { name: error.name, message: error.message } : error,
				),
		);
}

async function connect(): Promise<void> {
	const client = await connectDevframe({ baseURL: base });
	const scoped = scopeVkma(client);
	const execs = new AbortController();
	currentExecs = execs;
	current = scoped;

	scoped.rpc.register(clientExecute as never);
	scoped.rpc.callEvent(VKMA_RPC.hello, clientInfo());
	flush();
	reconnectDelay = 500;

	client.events.on("connection:status", (status: string) => {
		if (status === "disconnected" || status === "error") {
			execs.abort();
			if (current !== scoped) {
				return;
			}
			current = undefined;
			scheduleReconnect();
		}
	});
}

function scheduleReconnect(): void {
	if (reconnectTimer !== undefined) {
		return;
	}
	reconnectTimer = setTimeout(() => {
		reconnectTimer = undefined;
		connect().catch((error: unknown) => {
			console.warn("[vkma] collector reconnect failed:", error);
			scheduleReconnect();
		});
	}, reconnectDelay);
	reconnectDelay = Math.min(reconnectDelay * 2, 10_000);
}

async function main(): Promise<void> {
	reassertIds = watchClientIds();
	const [handle] = await Promise.all([
		waitForBridge(),
		// give the claim handshake its window before the first hello, so a
		// duplicated tab registers under its fresh id right away
		reassertIds !== undefined
			? new Promise<void>(resolve => setTimeout(resolve, CLAIM_WINDOW_MS))
			: Promise.resolve(),
	]);
	bridgeGlobal = handle;

	const trace = pluginConfig.initiator === true;
	const early = trace
		? (
				globalThis as typeof globalThis & {
					__VKMA_EARLY_STACKS__?: () => WeakMap<object, string>;
				}
			).__VKMA_EARLY_STACKS__?.()
		: undefined;
	if (bridgeGlobal) {
		// Subscribe, then catch up on the ring in the same turn: the
		// subscription delivers live traffic only, the ring holds what the
		// app emitted before this script executed, and nothing is emitted
		// between the two calls, so the queue reads in order whether the
		// browser extension's relay attached first or not. `vk-connect` is
		// vk-bridge's own transport chatter, not VK semantics: skip it.
		bridgeGlobal.tap.subscribe(event => {
			if (event.name === "vk-connect") {
				return;
			}
			const initiator =
				trace && event.kind === "send" ? captureInitiator(location.origin) : undefined;
			queue.push(initiator ? { ...event, initiator } : event);
		});
		for (const event of bridgeGlobal.tap.drain()) {
			if (event.name !== "vk-connect") {
				const stack = early?.get(event);
				const initiator = stack && parseInitiator(stack, location.origin);
				queue.push(initiator ? { ...event, initiator } : event);
			}
		}
	} else {
		console.info(
			"[vkma] bridge not detected — import @vkma.dev/bridge instead of @vkontakte/vk-bridge to capture events",
		);
	}

	await connect();
}

void main().catch((error: unknown) => {
	console.warn("[vkma] collector failed:", error);
	scheduleReconnect();
});

// Heartbeat + batched flush share one tick each.
let heartbeatTicks = 0;
setInterval(() => {
	heartbeatTicks++;
	if (reassertIds !== undefined && heartbeatTicks % REASSERT_EVERY === 0) {
		// a frozen twin may have answered nothing at claim time, so re-check
		reassertIds();
	}
	if (current !== undefined) {
		current.rpc.callEvent(VKMA_RPC.hello, clientInfo());
	}
}, HEARTBEAT_MS);
setInterval(flush, FLUSH_MS);

// Chrome throttles timers in background tabs, so on focus say hello right
// away instead of waiting for the next tick (the node flips the client
// back online immediately).
document.addEventListener("visibilitychange", () => {
	if (document.visibilityState === "visible") {
		if (current !== undefined) {
			current.rpc.callEvent(VKMA_RPC.hello, clientInfo());
		}
		flush();
	}
});

const storedPosition = (): unknown => {
	try {
		return localStorage.getItem(FAB_POSITION_STORAGE_KEY);
	} catch {
		return undefined;
	}
};

/** Stored preference (picked in the panel) → plugin config → default. */
const currentPosition = (): FabPosition =>
	normalizeFabPosition(storedPosition() ?? pluginConfig.fabPosition);

void import("./fab.ts").then(({ mountFab }) => {
	const fab = mountFab({
		base,
		getClientId: () => clientId,
		// Synchronous localStorage read: the FAB first appears at its
		// saved spot instead of gliding over from the default corner.
		position: currentPosition(),
	});
	retintFab = fab.retint;

	// The FAB placement is a localStorage preference of this dev server
	// origin: the (same-origin) panel writes it, the storage event
	// reaches this page and moves the FAB live. No RPC involved.
	fab.setPosition(currentPosition());
	window.addEventListener("storage", event => {
		if (event.key === FAB_POSITION_STORAGE_KEY) {
			fab.setPosition(normalizeFabPosition(event.newValue));
		}
	});
});
