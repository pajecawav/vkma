import Peer from "peerjs";
import type { DataConnection } from "peerjs";
import { channelBinding } from "../shared/channel-binding.ts";
import { ICE_SERVERS, RECONNECT_MAX_MS, RECONNECT_MIN_MS, SIGNALING } from "../shared/config.ts";
import type { HostMessage, InspectorMessage } from "../shared/protocol.ts";

/**
 * The inspector side of the WebRTC link: one anonymous peer dialing the
 * panel's id forever (the page outlives any panel reload. A stable id
 * reconnects without touching the snippet). This layer is transport
 * only. The challenge-response gate (dial-trust.ts) owns what may
 * travel on the channel. Direct or nothing: no TURN server exists in
 * the config, an unpierceable pair just keeps retrying.
 */

/** Cap on the ICE dance before we hang up and redial. */
const CONNECT_TIMEOUT_MS = 15_000;

export class InspectorTransport {
	private peer?: Peer;
	private conn?: DataConnection;
	private delay = RECONNECT_MIN_MS;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private watchdog: ReturnType<typeof setTimeout> | undefined;
	private stopped = false;

	public constructor(
		private readonly targetId: string,
		private readonly handlers: {
			onMessage(message: HostMessage): void;
			onOpen(binding: string): void;
			/** The channel went down (also fires for our own drop()). */
			onDown(): void;
		},
	) {}

	public start(): void {
		this.dial();
	}

	public stop(): void {
		this.stopped = true;
		clearTimeout(this.timer);
		clearTimeout(this.watchdog);
		const conn = this.conn;
		this.conn = undefined;
		conn?.close();
		const peer = this.peer;
		this.peer = undefined;
		peer?.destroy();
	}

	public isOpen(): boolean {
		return this.conn?.open ?? false;
	}

	/** Closing a channel before ICE completes does not emit `close`. */
	public drop(): void {
		const conn = this.conn;
		if (conn === undefined) {
			return;
		}
		this.conn = undefined;
		clearTimeout(this.watchdog);
		conn.close();
		this.handlers.onDown();
		this.scheduleRedial();
	}

	public send(message: InspectorMessage): void {
		if (this.conn?.open) {
			void this.conn.send(message);
		}
	}

	private dial(): void {
		if (this.stopped) {
			return;
		}
		const previous = this.peer;
		this.peer = undefined;
		previous?.destroy();
		const peer = new Peer({
			debug: 0,
			...SIGNALING,
			config: { iceServers: ICE_SERVERS },
		});
		this.peer = peer;

		peer.on("open", () => {
			if (this.stopped || this.peer !== peer) {
				return;
			}
			const conn = peer.connect(this.targetId, { reliable: true });
			this.conn = conn;

			// An ICE pair that never completes fires nothing on its own.
			// Hang up and redial instead of hanging silently.
			this.watchdog = setTimeout(() => {
				if (this.conn === conn && !conn.open) {
					this.drop();
				}
			}, CONNECT_TIMEOUT_MS);

			conn.on("open", () => {
				if (this.conn !== conn) {
					return;
				}
				clearTimeout(this.watchdog);
				const binding = channelBinding(conn.peerConnection, "inspector");
				if (binding === undefined) {
					this.drop();
					return;
				}
				this.handlers.onOpen(binding);
			});
			conn.on("data", data => {
				if (this.conn === conn && conn.open) {
					this.handlers.onMessage(data as HostMessage);
				}
			});
			const down = () => {
				if (this.conn === conn) {
					this.drop();
				}
			};
			conn.on("close", down);
			conn.on("error", down);
		});

		peer.on("error", (error: Error & { type?: string }) => {
			if (this.stopped || this.peer !== peer) {
				return;
			}
			if (error.type === "peer-unavailable") {
				// the panel is closed. Its id lives on the broker only while
				// the page is open; keep dialing until it returns
				this.drop();
				this.scheduleRedial();
				return;
			}
			// broker/network trouble, recycle the whole peer
			this.drop();
			peer.destroy();
			if (this.peer === peer) {
				this.peer = undefined;
			}
			this.scheduleRedial();
		});
		peer.on("disconnected", () => {
			if (this.peer === peer && !this.isOpen()) {
				this.drop();
				this.scheduleRedial();
			}
		});
	}

	private scheduleRedial(): void {
		if (this.stopped || this.timer !== undefined) {
			return;
		}
		const jitter = Math.random() * this.delay * 0.3;
		this.timer = setTimeout(() => {
			this.timer = undefined;
			this.dial();
		}, this.delay + jitter);
		this.delay = Math.min(this.delay * 2, RECONNECT_MAX_MS);
	}

	public markVerified(): void {
		this.delay = RECONNECT_MIN_MS;
	}
}
