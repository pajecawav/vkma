/**
 * Wire protocol shared by every vkma.dev surface: the devtools node side,
 * its inject collector, the devtools-extension contexts and the SPA panel.
 * Kept structurally identical to `BridgeTapEvent` from `@vkma.dev/bridge`
 * but declared here so no consumer depends on the bridge at runtime.
 *
 * This module is types + tiny pure helpers only. No zod, so bundlers that
 * never touch `./schemas` (the devtools node side) don't pull it in.
 */

export type BridgeDirection = "out" | "in";
export type BridgeEventKind = "send" | "response" | "event";

export interface WireEvent {
	/** Tap-local id; unique per client, pairs responses with sends. */
	id: number;
	ts: number;
	clientId: string;
	direction: BridgeDirection;
	kind: BridgeEventKind;
	name: string;
	payload?: unknown;
	reqId?: number;
	ok?: boolean;
	/** Global sequence assigned by the collecting side (node / extension host). */
	seq: number;
	/**
	 * Epoch of the collecting side's store instance. The extension's host
	 * store dies with the page (seq restarts on reload), so panels key
	 * their dedupe by (runId, seq) and drop other runs' events.
	 */
	runId: string;
}

export interface ClientInfo {
	clientId: string;
	/** Fresh per page load: a reload starts a new session and wipes history. */
	sessionId: string;
	connectedAt: number;
	lastSeenAt: number;
	ua: string;
	url: string;
	/** `iframe` | `mobile-web` | `desktop-web` | `android` | `ios` | `standalone` */
	platform: string;
	/** Whether a vkma bridge handle was found on the page (direct-connect). */
	bridge: boolean;
	appId?: string;
	launchParams?: Record<string, string>;
}

export type ClientStatus = ClientInfo & {
	/** Computed by the collecting side: heartbeat within the online TTL. */
	online: boolean;
};

/** Collector and store deadlines; panel RPC must outlive the store. */
export const EXEC_TIMEOUT_MS = 60_000;
export const EXEC_RPC_TIMEOUT_MS = 70_000;

export type ExecResult =
	| { status: "ok"; payload: unknown }
	| { status: "error"; payload: unknown }
	| { status: "no-client"; clientId: string }
	| { status: "forbidden"; clientId: string }
	| { status: "timeout" };

export interface ExecResultReport {
	execId: number;
	clientId: string;
	ok: boolean;
	payload?: unknown;
}

export interface DevtoolsState {
	/** Epoch of the store that produced this snapshot (see WireEvent.runId). */
	runId: string;
	events: WireEvent[];
	clients: ClientStatus[];
}

/**
 * How a client's bridge traffic is captured. `direct`. The page runs
 * `@vkma.dev/bridge`, its tap is authoritative (replay buffer, pairing,
 * execute through the app's own instance). `spy`. A foreign bridge
 * (`@vkontakte/vk-bridge` in prod or third-party apps): events are
 * reconstructed from a second bridge instance in the isolated world
 * (host → app) and the top-frame vk-connect sniffer (app → host).
 */
export type CaptureMode = "direct" | "spy";

/**
 * The reserved window-message channel between the MAIN-world relay and
 * the isolated-world collector (same frame, same window). Lives in the
 * zod-free root: the relay must stay dependency-free.
 */
export const RELAY_CHANNEL = "__vkmaExt";

/**
 * The pre-`vk_` launch params of VK's legacy games/api.php era. Games
 * (tapclap & co) still launch with `api_id`/`viewer_id`/`sid` instead of
 * the modern `vk_*` set. Hand-curated on purpose: launch params are the
 * ONLY page data a collector may ship, so foreign query keys (`code`,
 * `email`, utm…) must never match. `secret` and friends are credentials.
 * The UI blurs them (SENSITIVE_PARAMS in @vkma.dev/ui).
 */
export const LEGACY_LAUNCH_KEYS: ReadonlySet<string> = new Set([
	"access_token",
	"access_token_settings",
	"ads_app_id",
	"api_id",
	"api_settings",
	"api_url",
	"auth_key",
	"group_id",
	"group_whitelist_scopes",
	"hash",
	"is_app_user",
	"is_favorite",
	"is_secure",
	"is_widescreen",
	"language",
	"lc_name",
	"parent_language",
	"platform",
	"referrer",
	"secret",
	"sid",
	"sign",
	"sign_keys",
	"stats_hash",
	"timestamp",
	"user_id",
	"viewer_id",
	"viewer_type",
	"whitelist_scopes",
]);

/** True for every launch param a collector may report: `vk_*`, the
 * classic standalone keys and the legacy game set above. */
export function isLaunchParamKey(key: string): boolean {
	return key.startsWith("vk_") || LEGACY_LAUNCH_KEYS.has(key);
}

/**
 * Panel-facing connection states. The devtools SPA maps devframe transport
 * states onto these; the extension adapter reports its werpc port health.
 */
export type ConnectionStatus =
	| "connecting"
	| "connected"
	| "unauthorized"
	| "disconnected"
	| "error";

export { CLIENT_PALETTE, clientColorIndex } from "./colors.ts";
