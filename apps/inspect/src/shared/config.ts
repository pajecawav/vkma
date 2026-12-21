/**
 * Deployment-shaped constants of the inspect transport. The signaling
 * broker is self-hosted. The public PeerJS cloud sat here before: it sits behind
 * Cloudflare, blocked in Russia. The broker only pairs the two sides; the
 * data itself never leaves the DTLS DataChannel.
 *
 * ICE policy is deliberate and load-bearing: STUN-only, and TURN is not
 * in the config at any value. Relay servers are architecturally absent,
 * so a pair that cannot connect directly fails honestly (LAN always
 * works; many LTE↔broadband pairs do via STUN; symmetric NAT does not).
 */
import type { PeerOptions } from "peerjs";

/**
 * Google's public STUN, alone: the one entry the inspector shipped with.
 * Adding more is safe (a STUN server sees only the public IP of both
 * sides at dial time and cannot alter the connection: candidates are
 * checked pairwise with secrets it never sees), but pick them from inside
 * the target network. Reachability is per network, a dev machine proves
 * nothing about Russia (Twilio's answered there in 44 ms and is
 * unreachable from Russia), and STUN hosts do not answer ICMP ping. Then
 * libwebrtc asks every distinct address in parallel and drops duplicates
 * (`stun1..4.l.google.com` are stun's own address), so one entry per
 * operator. config.test.ts pins the shape.
 */
export const ICE_SERVERS: NonNullable<PeerOptions["config"]>["iceServers"] = [
	{ urls: "stun:stun.l.google.com:19302" },
];

/** The broker runs the defaults this leaves out: path "/" and key
 * "peerjs" on both sides of the wire. */
export const SIGNALING: Pick<PeerOptions, "host" | "secure" | "port"> = {
	host: "peer.inspect.vkma.dev",
	secure: true,
	port: 443,
};

/** Both peers use the same broker and STUN policy, with PeerJS logging off by default. */
export function peerOptions(): PeerOptions {
	// PeerJS declares an options class but ships no public constructor.
	// oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment
	return { ...SIGNALING, config: { iceServers: ICE_SERVERS } };
}

/** Collector heartbeat, also the host's online TTL clock (15 s). */
export const HEARTBEAT_MS = 5_000;
/** Event batch cadence (the devtools collector's flush rhythm). */
export const FLUSH_MS = 250;
/** The duplicate-tab claim handshake window before first use of an id. */
export const CLAIM_WINDOW_MS = 180;
/** How long the collector waits for `__vkmaDevtoolsBridge` before spy
 * mode is final (matches the devtools/extension collectors). */
export const BRIDGE_WAIT_MS = 10_000;
/** Reconnect backoff bounds: the inspector's dial loop and the panel's
 * dial-back to the broker. */
export const RECONNECT_MIN_MS = 500;
export const RECONNECT_MAX_MS = 10_000;
/** Messages parked while a connection awaits gate approval. */
export const MAX_PENDING_BUFFER = 200;
/** The wire bound on one events batch. The host drops whole batches
 * over it (a flush must chunk, never splice-and-hope). */
export const MAX_EVENTS = 200;
/** How long the inspector waits for the panel's challenge-proof before
 * dropping the dial (the answerer cannot sign, since it is not the panel). */
export const VERIFICATION_TIMEOUT_MS = 5_000;
/** Ceiling on simultaneously parked DataConnections. Admission capacity
 * exists only with an operator to answer the approval cards. */
export const MAX_CONNS = 24;
/** Byte budget for one connection's parked messages (the message-count
 * cap alone lets a single oversized hello park megabytes). */
export const MAX_PARKED_BYTES = 256 * 1024;

/** Peer id shape: `vkma-inspect-` + 26 URL-safe chars (~128 bits). The id
 * IS the capability. Anyone holding it can connect as an inspector. */
export const PEER_ID_PREFIX = "vkma-inspect-";
export const PEER_ID_RANDOM_LENGTH = 26;
