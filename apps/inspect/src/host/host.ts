import { DevtoolsStore } from "@vkma.dev/devtools/store";
import type {
	ClientInfo,
	ClientStatus,
	DevtoolsState,
	ExecResult,
	WireEvent,
} from "@vkma.dev/protocol";
import { challengeTranscript } from "../shared/channel-binding.ts";
import { MAX_CONNS, MAX_PARKED_BYTES, MAX_PENDING_BUFFER } from "../shared/config.ts";
import { PROTOCOL_VERSION, type HostMessage } from "../shared/protocol.ts";
import { Gate } from "./gate.ts";
import { BatchedHub, Hub } from "./hub.ts";
import {
	parseInspectorMessage,
	type ParsedChallenge,
	type ParsedHello,
	type ParsedInspectorMessage,
} from "./messages.ts";

/**
 * The inspect "node side", the extension host script's counterpart,
 * living in the panel page itself (panel and store share one process,
 * so the panel reads the hubs directly instead of an RPC). Transport
 * agnostic: the PeerJS layer feeds it connections and raw messages,
 * everything below is pure state plus broadcasts.
 */

/** What the PeerJS layer registers for every live DataConnection. */
export interface HostChannel {
	binding(): string | undefined;
	send(message: HostMessage): void;
	close(): void;
}

export interface ApprovalRequest {
	requestId: string;
	clientId: string;
	info: ClientInfo;
	receivedAt: number;
}

export interface InspectClientStatus extends ClientStatus {
	canRevokeAccess: boolean;
}

interface ConnState {
	channel: HostChannel;
	admissionTimer?: ReturnType<typeof setTimeout>;
	challengeAnswered?: boolean;
	claim?: ParsedHello;
	requestId?: string;
	/** Set by the first hello; frozen afterwards, one connection, one
	 * identity (heartbeats may not re-claim a different clientId). */
	clientId?: string;
	/** Gate verdict while the human has not answered yet. */
	pending?: ApprovalRequest;
	/** Messages parked behind the gate, bounded by count
	 * AND bytes; replayed in arrival order once the connection is
	 * admitted. */
	buffered: ParsedInspectorMessage[];
	parkedBytes: number;
	/** This connection passed the gate (allow-once, always-allow, or the
	 * gate being off). Admission is a property of the CONNECTION: until
	 * it is set, every message type parks, hello included. */
	admitted?: boolean;
}

const HELLO_TIMEOUT_MS = 15_000;
const APPROVAL_TIMEOUT_MS = 120_000;

export class InspectHost {
	public readonly store = new DevtoolsStore();
	public readonly timelineHub = new BatchedHub<WireEvent>(100);
	public readonly clientsHub = new Hub<InspectClientStatus[]>();
	public readonly sessionResetHub = new Hub<{ clientId: string }>();
	public readonly approvalsHub = new Hub<ApprovalRequest[]>();

	private readonly gate = new Gate();
	private readonly conns = new Set<ConnState>();
	private readonly byClient = new Map<string, ConnState>();
	private fingerprintTimer: ReturnType<typeof setInterval> | undefined;
	/** Signs the inspectors' challenges, the dial-direction trust anchor
	 * (shared/signing.ts). Set once the key pair has loaded. */
	private signer?: (nonce: string) => Promise<string>;

	public constructor() {
		// The registry's online/offline fingerprint flips on a timer, not
		// on hello. Broadcast it like every node side does. (Also
		// recomputed on hello: a throttled background panel skips timers.)
		let lastFingerprint = "";
		this.fingerprintTimer = setInterval(() => {
			const fingerprint = this.fingerprint();
			if (fingerprint !== lastFingerprint) {
				lastFingerprint = fingerprint;
				this.broadcastClients();
			}
		}, 5_000);
	}

	public dispose(): void {
		clearInterval(this.fingerprintTimer);
		for (const state of this.conns) {
			clearTimeout(state.admissionTimer);
			state.channel.close();
		}
		this.conns.clear();
		this.byClient.clear();
	}

	// --- gate ----------------------------------------------------------------------

	public isGateEnabled(): boolean {
		return this.gate.isEnabled();
	}

	public setGateEnabled(enabled: boolean): void {
		this.gate.setEnabled(enabled);
		// Turning the gate off lets every undecided connection in right
		// away (parked connections included, pending hello or not), and
		// their parked messages replay in arrival order.
		if (!enabled) {
			for (const state of this.conns) {
				if (state.admitted) {
					continue;
				}
				if (state.claim !== undefined) {
					this.admit(state, state.claim);
				}
			}
		}
		this.publishApprovals();
	}

	/** Approve a parked connection and replay everything it sent while
	 * the human was deciding. */
	public approve(requestId: string, remember: boolean): void {
		const state = [...this.conns].find(state => state.pending?.requestId === requestId);
		const claim = state?.claim;
		if (!state || !claim) {
			return;
		}
		if (this.admit(state, claim)) {
			this.gate.approve(this.principal(claim), remember, claim.info);
		}
		this.publishApprovals();
	}

	/** Deny one connection and revoke its credential, even after admission. */
	public deny(requestId: string): void {
		const state = [...this.conns].find(state => state.requestId === requestId);
		if (state?.claim !== undefined) {
			this.gate.deny(this.principal(state.claim));
			this.dropChannel(state.channel);
		}
	}

	public revokeClient(clientId: string): void {
		// Revoking from a live client card also ends a one-time admission.
		const claim = this.byClient.get(clientId)?.claim;
		if (claim) {
			this.gate.deny(this.principal(claim));
		}
		this.revokeTrusted(clientId);
	}

	public trustedClients() {
		return this.gate.trustedClients(clientId => {
			const claim = this.byClient.get(clientId)?.claim;
			return claim && this.principal(claim);
		});
	}

	public revokeTrusted(clientId?: string): void {
		this.gate.revokeTrusted(clientId);
		// A one-time connection can share an old client's public ID. Only
		// close channels whose actual saved credential was revoked.
		for (const state of this.conns) {
			if (state.claim && this.gate.isDenied(this.principal(state.claim))) {
				this.dropChannel(state.channel);
			}
		}
		this.broadcastClients();
	}

	/** Rotate: trust is re-anchored to a fresh capability. Remembered
	 * approvals from the old id's world must not survive it. */
	public clearApprovals(): void {
		this.gate.clearApproved();
		this.publishApprovals();
	}

	// --- connections ---------------------------------------------------------------

	/** The dial-direction trust anchor: an inspector ships credentials
	 * only after this signature verifies (until the key has loaded the
	 * challenges go unanswered and dials redial, self-healing). */
	public setSigner(signer: (nonce: string) => Promise<string>): void {
		this.signer = signer;
	}

	public addChannel(channel: HostChannel): void {
		// Bounded connection set: every parked connection waits for a
		// human answer, so admission capacity is operator-owned.
		if (this.conns.size >= MAX_CONNS) {
			channel.close();
			return;
		}
		const state: ConnState = { channel, buffered: [], parkedBytes: 0 };
		this.conns.add(state);
		this.scheduleAdmissionExpiry(state, HELLO_TIMEOUT_MS);
	}

	public dropChannel(channel: HostChannel): void {
		const state = this.find(channel);
		if (state === undefined) {
			return;
		}
		this.conns.delete(state);
		clearTimeout(state.admissionTimer);
		if (state.clientId !== undefined && this.byClient.get(state.clientId) === state) {
			this.byClient.delete(state.clientId);
			this.broadcastClients();
		}
		if (state.pending !== undefined) {
			this.publishApprovals();
		}
		channel.close();
	}

	/** The PeerJS layer's data tap, zod first, gate second. */
	public handleMessage(channel: HostChannel, data: unknown): void {
		const state = this.find(channel);
		if (state === undefined) {
			return;
		}
		const message = parseInspectorMessage(data);
		if (message === undefined) {
			return; // malformed foreign input drops silently
		}
		// The challenge is answered BEFORE any admission logic, by design:
		// the proof discloses nothing (the public key ships in the
		// snippet), and without it the inspector never sends the hello.
		// No approval card could ever surface.
		if (message.t === "challenge") {
			void this.answerChallenge(state, message);
			return;
		}
		// Admission is a property of the CONNECTION, not of the hello
		// branch: an undecided connection parks EVERY message type
		// (bounded), so a peer that never says hello (and therefore never
		// faces an approval card) cannot reach the store at all. The
		// hello itself still flows to dispatch: it is the message that
		// decides (deny / park behind a card / auto-admit a remembered id).
		if (!state.admitted && message.t !== "hello") {
			this.park(state, message);
			return;
		}
		this.dispatch(state, message);
	}

	// --- panel surface ---------------------------------------------------------------

	public snapshot(): Omit<DevtoolsState, "clients"> & { clients: InspectClientStatus[] } {
		return {
			runId: this.store.runId,
			events: this.store.snapshotEvents(),
			clients: this.listClients(),
		};
	}

	public pendingApprovals(): ApprovalRequest[] {
		return [...this.conns]
			.map(state => state.pending)
			.filter((pending): pending is ApprovalRequest => pending !== undefined);
	}

	public async execute(
		clientId: string,
		name: string,
		params: Record<string, unknown> | undefined,
		sessionId?: string,
	): Promise<ExecResult> {
		const bound = this.byClient.get(clientId);
		const client = this.store.getClient(clientId);
		if (!client || !bound || (sessionId !== undefined && sessionId !== client.sessionId)) {
			return { status: "no-client", clientId };
		}
		// The pending exec remembers the channel it was routed to: an
		// exec-result settles it only when it returns on that connection.
		const { execId, promise } = this.store.beginExec(bound.channel);
		bound.channel.send({
			v: PROTOCOL_VERSION,
			t: "execute",
			execId,
			clientId,
			name,
			params,
		});
		// A dropped connection settles through the store's 60 s guard.
		return promise;
	}

	public deleteClients(clientIds: string[]): string[] {
		// Closed channels are offline immediately, even before the heartbeat TTL.
		const removed = [
			...this.store.deleteClients(
				clientIds.filter(id => !this.byClient.has(id)),
				Infinity,
			),
			...this.store.deleteClients(clientIds.filter(id => this.byClient.has(id))),
		];
		if (removed.length > 0) {
			this.broadcastClients();
		}
		return removed;
	}

	// --- internals -------------------------------------------------------------------

	private async answerChallenge(state: ConnState, message: ParsedChallenge): Promise<void> {
		if (state.challengeAnswered) {
			return;
		}
		const signer = this.signer;
		const binding = state.channel.binding();
		if (signer === undefined || binding === undefined) {
			return; // key still loading, the inspector redials
		}
		state.challengeAnswered = true;
		try {
			const sig = await signer(challengeTranscript(binding, message.nonce));
			state.channel.send({
				v: PROTOCOL_VERSION,
				t: "challenge-proof",
				nonce: message.nonce,
				sig,
			});
		} catch {
			return; // signing failure is silence, the dial redials
		}
	}

	private find(channel: HostChannel): ConnState | undefined {
		for (const state of this.conns) {
			if (state.channel === channel) {
				return state;
			}
		}
		return undefined;
	}

	/** Park a message behind the gate: bounded by count AND bytes (a
	 * count-only cap lets one oversized message park megabytes). */
	private park(state: ConnState, message: ParsedInspectorMessage): void {
		if (state.buffered.length >= MAX_PENDING_BUFFER) {
			return; // drop-newest, bounded
		}
		let size: number;
		try {
			size = JSON.stringify(message).length;
		} catch {
			return;
		}
		if (state.parkedBytes + size > MAX_PARKED_BYTES) {
			return; // byte budget exhausted, the card still surfaces
		}
		state.buffered.push(message);
		state.parkedBytes += size;
	}

	private principal(hello: ParsedHello): string {
		return JSON.stringify([hello.info.clientId, hello.resumeKey]);
	}

	private scheduleAdmissionExpiry(state: ConnState, timeout: number): void {
		clearTimeout(state.admissionTimer);
		state.admissionTimer = setTimeout(() => this.dropChannel(state.channel), timeout);
	}

	private admit(state: ConnState, hello: ParsedHello): boolean {
		clearTimeout(state.admissionTimer);
		const parked = state.buffered;
		state.pending = undefined;
		state.buffered = [];
		state.parkedBytes = 0;
		state.admitted = true;
		this.register(state, hello.info);
		if (!this.conns.has(state)) {
			return false;
		}
		for (const message of parked) {
			this.dispatch(state, message);
		}
		return true;
	}

	private dispatch(state: ConnState, message: ParsedInspectorMessage): void {
		switch (message.t) {
			case "hello": {
				const info = message.info;
				const principal = this.principal(message);
				if (state.claim !== undefined && this.principal(state.claim) !== principal) {
					this.dropChannel(state.channel);
					return;
				}
				if (this.gate.isDenied(principal)) {
					this.dropChannel(state.channel);
					return;
				}
				if (state.admitted) {
					this.register(state, info);
					return;
				}
				if (state.claim !== undefined) {
					return; // the operator's pending card is immutable
				}
				if (this.byClient.has(info.clientId)) {
					this.dropChannel(state.channel);
					return;
				}
				state.claim = message;
				state.requestId = crypto.randomUUID();
				const trusted = this.gate.isApproved(principal);
				if (this.gate.isEnabled() && !trusted) {
					state.pending = {
						requestId: state.requestId,
						clientId: info.clientId,
						info,
						receivedAt: Date.now(),
					};
					this.scheduleAdmissionExpiry(state, APPROVAL_TIMEOUT_MS);
					this.publishApprovals();
					return;
				}
				if (this.admit(state, message) && trusted) {
					this.gate.approve(principal, true, info);
					this.publishApprovals();
				}
				return;
			}
			case "events": {
				// Identity is the connection's, not the message's: an
				// admitted connection may report events only for the
				// clientId it registered with.
				if (state.clientId === undefined || state.clientId !== message.clientId) {
					return;
				}
				const client = this.store.getClient(message.clientId);
				if (client === undefined) {
					return; // hello must precede, the store drops unknowns anyway
				}
				const out = message.events.filter(event => event.name !== "vk-connect");
				const stamped = this.store.pushEvents(message.clientId, out);
				if (stamped.length > 0) {
					this.timelineHub.pushMany(stamped);
				}
				return;
			}
			case "exec-result": {
				// Same identity binding, plus the store's owner check: the
				// report must come back on the connection the execute was
				// routed to.
				if (state.clientId === undefined || state.clientId !== message.clientId) {
					return;
				}
				this.store.settleExec(message, state.channel);
				return;
			}
		}
	}

	/** hello semantics, the devtools/extension contract verbatim, plus
	 * the one-connection-one-identity freeze. */
	private register(state: ConnState, info: ClientInfo): void {
		if (state.clientId !== undefined && state.clientId !== info.clientId) {
			return; // one connection, one identity. Heartbeats only
		}
		const incumbent = this.byClient.get(info.clientId);
		if (incumbent !== undefined && incumbent !== state) {
			// A second live connection claiming a known id: the incumbent
			// keeps it, the claimant is closed, never a silent takeover
			// (the operator's executes must not reroute to an unapproved
			// peer that learned the id).
			this.dropChannel(state.channel);
			return;
		}
		if (state.clientId === undefined) {
			state.clientId = info.clientId;
		}
		this.byClient.set(info.clientId, state);

		const previous = this.store.getClient(info.clientId);
		const sessionChanged = previous !== undefined && previous.sessionId !== info.sessionId;
		// Spy → direct flip: the page bridge's ring covers the whole page
		// load, so the spy-era reconstruction must not survive next to it.
		const captureFlipped = previous !== undefined && !previous.bridge && info.bridge;

		if (sessionChanged || captureFlipped) {
			this.store.purgeEvents(info.clientId);
			this.timelineHub.discard(event => event.clientId === info.clientId);
			this.sessionResetHub.publish({ clientId: info.clientId });
			this.store.touchClient(info);
			this.broadcastClients();
			return;
		}

		if (this.store.touchClient(info)) {
			this.broadcastClients();
		}
	}

	private broadcastClients(): void {
		this.clientsHub.publish(this.listClients());
	}

	private listClients(): InspectClientStatus[] {
		const approved = new Set(this.gate.trustedClients().map(client => client.clientId));
		return this.store.listClients().map(client =>
			Object.assign(client, {
				online: client.online && this.byClient.has(client.clientId),
				canRevokeAccess:
					approved.has(client.clientId) || this.byClient.has(client.clientId),
			}),
		);
	}

	private publishApprovals(): void {
		this.approvalsHub.publish(this.pendingApprovals());
	}

	private fingerprint(): string {
		return this.store
			.listClients()
			.map(client => `${client.clientId}:${client.online ? 1 : 0}`)
			.join(",");
	}
}
