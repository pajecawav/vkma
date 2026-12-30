import type { ClientInfo } from "@vkma.dev/protocol";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PROTOCOL_VERSION } from "../shared/protocol.ts";
import { InspectHost, type HostChannel, type ApprovalRequest } from "./host.ts";

/**
 * The host's hello/gate/exec contract, driven through fake channels,
 * exactly what the PeerJS layer feeds it in production.
 */

class FakeChannel implements HostChannel {
	public sent: import("../shared/protocol.ts").HostMessage[] = [];
	public closed = false;

	public binding(): string {
		return "test-binding";
	}

	public send(message: import("../shared/protocol.ts").HostMessage): void {
		this.sent.push(message);
	}

	public close(): void {
		this.closed = true;
	}
}

const info = (clientId: string, overrides: Partial<ClientInfo> = {}): ClientInfo => ({
	clientId,
	sessionId: "s1",
	connectedAt: 1_000,
	lastSeenAt: Date.now(),
	ua: "test",
	url: "https://app.example.com/?vk_app_id=42",
	platform: "android",
	bridge: false,
	appId: "42",
	launchParams: { vk_app_id: "42" },
	...overrides,
});

const hello = (client: ClientInfo, resumeKey = "a".repeat(43)) => ({
	v: PROTOCOL_VERSION,
	t: "hello" as const,
	info: client,
	resumeKey,
});
const events = (clientId: string, rows: unknown[]) => ({
	v: PROTOCOL_VERSION,
	t: "events" as const,
	clientId,
	events: rows,
});
const tapSend = (id: number, name = "VKWebAppInit") => ({
	id,
	ts: id,
	direction: "out" as const,
	kind: "send" as const,
	name,
});

afterEach(() => {
	localStorage.clear();
	vi.useRealTimers();
});

describe("InspectHost", () => {
	it("revokes a legacy grant without disconnecting a different one-time holder of the same ID", () => {
		const principal = JSON.stringify(["client", "a".repeat(43)]);
		localStorage.setItem("vkma:inspect:approved-credentials", JSON.stringify([principal]));
		const host = new InspectHost();
		const once = new FakeChannel();
		host.addChannel(once);
		host.handleMessage(once, hello(info("client"), "b".repeat(43)));
		host.approve(host.pendingApprovals()[0].requestId, false);
		expect(host.trustedClients()).toEqual([{ clientId: "client", connected: false }]);
		host.revokeTrusted("client");
		expect(host.trustedClients()).toEqual([]);
		expect(once.closed).toBe(false);
		host.dropChannel(once);
		const retry = new FakeChannel();
		host.addChannel(retry);
		host.handleMessage(retry, hello(info("client")));
		expect(retry.closed).toBe(true);
		host.dispose();
	});

	it("keeps labels after reload, revoking only remembered connections on reset", () => {
		const host = new InspectHost();
		const remembered = new FakeChannel();
		const once = new FakeChannel();
		for (const [id, channel] of [
			["remembered", remembered],
			["once", once],
		] as const) {
			host.addChannel(channel);
			host.handleMessage(channel, hello(info(id)));
			host.approve(host.pendingApprovals()[0].requestId, id === "remembered");
		}
		const fresh = new InspectHost();
		expect(fresh.trustedClients()).toEqual([
			{
				clientId: "remembered",
				platform: "android",
				host: "app.example.com",
				appId: "42",
				connected: false,
			},
		]);
		host.handleMessage(remembered, events("remembered", [tapSend(1)]));
		expect(host.trustedClients()[0].connected).toBe(true);
		host.revokeTrusted();
		expect(remembered.closed).toBe(true);
		expect(once.closed).toBe(false);
		expect(host.snapshot().events).toHaveLength(1);
		expect(fresh.trustedClients()).toEqual([]);
		const retry = new FakeChannel();
		host.addChannel(retry);
		host.handleMessage(retry, hello(info("remembered")));
		expect(retry.closed).toBe(true);
		host.dispose();
		fresh.dispose();
	});
	it("revokes a client's saved approval and active channel without removing history or other grants", () => {
		const host = new InspectHost();
		const revoked = new FakeChannel();
		const other = new FakeChannel();
		host.addChannel(revoked);
		host.addChannel(other);
		host.handleMessage(revoked, hello(info("revoked")));
		host.approve(host.pendingApprovals()[0].requestId, true);
		host.handleMessage(other, hello(info("other")));
		host.approve(host.pendingApprovals()[0].requestId, true);
		host.handleMessage(revoked, events("revoked", [tapSend(1)]));
		host.revokeClient("revoked");

		expect(revoked.closed).toBe(true);
		expect(other.closed).toBe(false);
		expect(host.snapshot().events).toMatchObject([{ clientId: "revoked" }]);
		expect(
			host.snapshot().clients.find(client => client.clientId === "revoked")?.canRevokeAccess,
		).toBe(false);
		host.dispose();

		const reloaded = new InspectHost();
		const revokedAgain = new FakeChannel();
		const otherAgain = new FakeChannel();
		reloaded.addChannel(revokedAgain);
		reloaded.addChannel(otherAgain);
		reloaded.handleMessage(revokedAgain, hello(info("revoked")));
		reloaded.handleMessage(otherAgain, hello(info("other")));
		expect(reloaded.pendingApprovals().map(request => request.clientId)).toEqual(["revoked"]);
		expect(reloaded.snapshot().clients.map(client => client.clientId)).toEqual(["other"]);
		reloaded.dispose();
	});

	it("can revoke an offline client's remembered approval from its retained card", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("offline")));
		host.approve(host.pendingApprovals()[0].requestId, true);
		host.dropChannel(channel);
		expect(host.snapshot().clients[0].canRevokeAccess).toBe(true);
		host.revokeClient("offline");
		expect(host.snapshot().clients[0].canRevokeAccess).toBe(false);
		host.dispose();
	});

	it("expires channels waiting for hello or approval without closing an admitted channel", () => {
		vi.useFakeTimers();
		const host = new InspectHost();
		try {
			const silent = new FakeChannel();
			const pending = new FakeChannel();
			const admitted = new FakeChannel();
			for (const channel of [silent, pending, admitted]) {
				host.addChannel(channel);
			}
			host.handleMessage(admitted, hello(info("admitted")));
			host.approve(host.pendingApprovals()[0].requestId, false);
			host.handleMessage(pending, hello(info("pending")));

			vi.advanceTimersByTime(15_000);
			expect(silent.closed).toBe(true);
			expect(pending.closed).toBe(false);
			vi.advanceTimersByTime(105_000);
			expect(pending.closed).toBe(true);
			expect(admitted.closed).toBe(false);
			expect(host.pendingApprovals()).toEqual([]);
		} finally {
			host.dispose();
		}
	});

	it("answers a challenge before admission — verification precedes credentials", async () => {
		const host = new InspectHost();
		host.setSigner(async nonce => `sig(${nonce})`);
		const channel = new FakeChannel();
		host.addChannel(channel);

		// the inspector must not ship its hello until the answering peer
		// signs, so the challenge is answered even while undecided (and
		// answering it discloses nothing: the public half is public)
		const nonce = "a".repeat(43);
		host.handleMessage(channel, { v: PROTOCOL_VERSION, t: "challenge", nonce });
		await Promise.resolve();
		expect(channel.sent).toEqual([
			{
				v: PROTOCOL_VERSION,
				t: "challenge-proof",
				nonce,
				sig: `sig(vkma-inspect:panel-proof:test-binding:${nonce})`,
			},
		]);
		// the challenge proves nothing about the sender, no admission
		expect(host.pendingApprovals()).toEqual([]);
		expect(host.snapshot().clients).toEqual([]);
	});

	it("a malformed challenge drops silently", async () => {
		const host = new InspectHost();
		host.setSigner(async nonce => `sig(${nonce})`);
		const channel = new FakeChannel();
		host.addChannel(channel);

		host.handleMessage(channel, { v: PROTOCOL_VERSION, t: "challenge", nonce: "short" });
		await Promise.resolve();
		expect(channel.sent).toEqual([]);
	});

	it("without a signer (key still loading) challenges go unanswered", async () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);

		host.handleMessage(channel, { v: PROTOCOL_VERSION, t: "challenge", nonce: "a".repeat(43) });
		await Promise.resolve();
		expect(channel.sent).toEqual([]);
	});

	it("registers a client on hello and broadcasts the registry", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const seen: unknown[] = [];
		host.clientsHub.subscribe(next => seen.push(next));

		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));

		expect(host.store.listClients().map(c => c.clientId)).toEqual(["c1"]);
		expect(seen).toHaveLength(1);
	});

	it("drops events from a client that never said hello", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, events("ghost", [tapSend(1)]));
		expect(host.store.snapshotEvents()).toHaveLength(0);
	});

	it("stamps accepted events with seq/runId and batches them out", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const batches: unknown[][] = [];
		host.timelineHub.subscribe(batch => batches.push(batch));

		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.handleMessage(channel, events("c1", [tapSend(1), tapSend(2, "vk-connect")]));
		host.timelineHub.flush();

		expect(batches).toHaveLength(1);
		const rows = batches[0] as { seq: number; name: string; runId: string; clientId: string }[];
		expect(rows.map(r => r.seq)).toEqual([1]); // vk-connect chatter filtered
		expect(rows[0].name).toBe("VKWebAppInit");
		expect(rows[0].runId).toBe(host.store.runId);
		expect(rows[0].clientId).toBe("c1");
	});

	it("a session change purges history and broadcasts the reset", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const resets: { clientId: string }[] = [];
		host.sessionResetHub.subscribe(next => resets.push(next));

		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1", { sessionId: "s1" })));
		host.handleMessage(channel, events("c1", [tapSend(1)]));
		expect(host.store.snapshotEvents()).toHaveLength(1);

		host.handleMessage(channel, hello(info("c1", { sessionId: "s2" })));
		expect(resets).toEqual([{ clientId: "c1" }]);
		expect(host.store.snapshotEvents()).toHaveLength(0);
	});

	it("does not deliver previous-session rows still waiting in a timeline batch", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const first = new FakeChannel();
		const second = new FakeChannel();
		host.addChannel(first);
		host.addChannel(second);
		host.handleMessage(first, hello(info("c1")));
		host.handleMessage(second, hello(info("c2")));
		const received: number[] = [];
		host.timelineHub.subscribe(batch => received.push(...batch.map(event => event.id)));

		host.handleMessage(first, events("c1", [tapSend(1)]));
		host.handleMessage(second, events("c2", [tapSend(2)]));
		host.handleMessage(first, hello(info("c1", { sessionId: "s2" })));
		host.handleMessage(first, events("c1", [tapSend(3)]));
		host.timelineHub.flush();

		expect(received).toEqual([2, 3]);
		host.dispose();
	});

	it("a spy→direct capture flip purges the spy-era reconstruction", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1", { bridge: false })));
		host.handleMessage(channel, events("c1", [tapSend(1)]));
		expect(host.store.snapshotEvents()).toHaveLength(1);

		host.handleMessage(channel, hello(info("c1", { bridge: true })));
		expect(host.store.snapshotEvents()).toHaveLength(0);
	});

	it("drops malformed input silently", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const channel = new FakeChannel();
		host.addChannel(channel);
		expect(() => {
			host.handleMessage(channel, { v: 9, t: "hello" });
			host.handleMessage(channel, "junk");
			host.handleMessage(channel, null);
		}).not.toThrow();
		expect(host.store.listClients()).toHaveLength(0);
	});

	// --- the gate ---------------------------------------------------------------

	it("parks an unknown client until approved, then replays the buffer", () => {
		const host = new InspectHost(); // gate ON by default
		const approvals: ApprovalRequest[][] = [];
		host.approvalsHub.subscribe(next => approvals.push(next));

		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.handleMessage(channel, events("c1", [tapSend(1)]));

		expect(host.store.listClients()).toHaveLength(0); // parked, not registered
		expect(approvals.at(-1)?.[0]?.info.appId).toBe("42");

		host.approve(host.pendingApprovals()[0].requestId, false);
		expect(approvals.at(-1)).toHaveLength(0);
		expect(host.store.listClients().map(c => c.clientId)).toEqual(["c1"]);
		host.timelineHub.flush();
		expect(host.store.snapshotEvents()).toHaveLength(1); // buffered replay
	});

	it("a page launched without an app id parks behind the gate like any other", () => {
		// PeerJS has no `undefined` on the wire: the inspector's
		// `appId: undefined` arrives as null. That hello used to drop at the
		// boundary, so a standalone page never got an approval card.
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, { ...hello(info("c1")), info: { ...info("c1"), appId: null } });

		expect(host.pendingApprovals().map(pending => pending.clientId)).toEqual(["c1"]);
		expect(host.pendingApprovals()[0]?.info.appId).toBeUndefined();
		expect(channel.closed).toBe(false);
	});

	it("allow-once admits the connection, not the client: a new connection re-parks", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.approve(host.pendingApprovals()[0].requestId, false);
		expect(host.pendingApprovals()).toHaveLength(0);

		// heartbeats on the live connection flow through
		host.handleMessage(channel, hello(info("c1")));
		expect(host.pendingApprovals()).toHaveLength(0);
		expect(host.store.listClients().map(c => c.clientId)).toEqual(["c1"]);

		// a fresh connection (page reload with a minted client id, or the
		// same id after the panel forgot nothing) faces the gate again
		const second = new FakeChannel();
		host.addChannel(second);
		host.handleMessage(second, hello(info("c2")));
		expect(host.pendingApprovals().map(pending => pending.clientId)).toEqual(["c2"]);
	});

	it("an always-allow approval survives a panel reload", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.approve(host.pendingApprovals()[0].requestId, true);

		const next = new InspectHost(); // fresh page load, same storage
		const reconnected = new FakeChannel();
		next.addChannel(reconnected);
		next.handleMessage(reconnected, hello(info("c1")));
		expect(next.store.listClients().map(c => c.clientId)).toEqual(["c1"]);
	});

	it("allows only the selected connection and keeps its first hello", () => {
		const host = new InspectHost();
		const first = new FakeChannel();
		const selected = new FakeChannel();
		host.addChannel(first);
		host.addChannel(selected);
		host.handleMessage(first, hello(info("c1", { appId: "1" }), "b".repeat(43)));
		host.handleMessage(selected, hello(info("c1", { appId: "2" })));
		const request = host.pendingApprovals()[1];
		host.handleMessage(selected, hello(info("c1", { appId: "3" })));
		host.approve(request.requestId, true);

		expect(host.pendingApprovals()).toHaveLength(1);
		expect(host.store.getClient("c1")?.appId).toBe("2");
		expect(host.snapshot().clients[0]).not.toHaveProperty("resumeKey");

		const next = new InspectHost();
		next.addChannel(first);
		next.handleMessage(first, hello(info("c1"), "b".repeat(43)));
		expect(next.pendingApprovals()).toHaveLength(1);
		expect(next.store.listClients()).toHaveLength(0);
	});

	it("a denied connection closes and stays silent when it returns", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.deny(host.pendingApprovals()[0].requestId);

		expect(channel.closed).toBe(true);
		const second = new FakeChannel();
		host.addChannel(second);
		host.handleMessage(second, hello(info("c1")));
		expect(second.closed).toBe(true); // denial is remembered for this load
		expect(host.store.listClients()).toHaveLength(0);
	});

	it("deny disconnects an already admitted connection too", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c-live")));
		const { requestId } = host.pendingApprovals()[0];
		host.approve(requestId, true);

		// the page turned hostile AFTER it was admitted: deny must cut
		// the live stream and revoke the future grant alike
		host.deny(requestId);
		expect(channel.closed).toBe(true);

		// and nothing flows back on a re-connect either
		const second = new FakeChannel();
		host.addChannel(second);
		host.handleMessage(second, hello(info("c-live")));
		expect(second.closed).toBe(true);
	});

	it("turning the gate off lets parked connections in immediately", () => {
		const host = new InspectHost();
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		expect(host.pendingApprovals()).toHaveLength(1);

		host.setGateEnabled(false);
		expect(host.pendingApprovals()).toHaveLength(0);
		expect(host.store.listClients().map(c => c.clientId)).toEqual(["c1"]);
	});

	// --- execute ------------------------------------------------------------------

	it("execute answers no-client for an unknown client", async () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		await expect(host.execute("ghost", "VKWebAppInit", {})).resolves.toEqual({
			status: "no-client",
			clientId: "ghost",
		});
	});

	it("execute routes to the owning channel and settles on exec-result", async () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));

		await expect(host.execute("c1", "Custom", {}, "old-page")).resolves.toEqual({
			status: "no-client",
			clientId: "c1",
		});
		expect(channel.sent.some(m => m.t === "execute")).toBe(false);
		const promise = host.execute("c1", "VKWebAppGetUserInfo", { user_id: 1 });
		const request = channel.sent.find(m => m.t === "execute");
		expect(request).toMatchObject({
			t: "execute",
			clientId: "c1",
			name: "VKWebAppGetUserInfo",
		});

		host.handleMessage(channel, {
			v: PROTOCOL_VERSION,
			t: "exec-result",
			execId: (request as { execId: number }).execId,
			clientId: "c1",
			ok: true,
			payload: { response: [] },
		});
		await expect(promise).resolves.toEqual({ status: "ok", payload: { response: [] } });
	});

	it("deleteClients removes only offline clients", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const now = Date.now();
		// one connection, one identity, two clients ride two channels
		const online = new FakeChannel();
		host.addChannel(online);
		host.handleMessage(online, hello(info("online", { lastSeenAt: now })));
		const stale = new FakeChannel();
		host.addChannel(stale);
		host.handleMessage(stale, hello(info("stale", { lastSeenAt: now - 60_000 })));

		expect(host.deleteClients(["online", "stale"])).toEqual(["stale"]);
		expect(host.store.listClients().map(c => c.clientId)).toEqual(["online"]);
	});

	// --- admission is a property of the connection ----------------------------------

	it("a connection that never says hello cannot reach the store at all", () => {
		const host = new InspectHost(); // gate ON
		const victim = new FakeChannel();
		host.addChannel(victim);
		host.handleMessage(victim, hello(info("victim")));
		host.approve(host.pendingApprovals()[0].requestId, false);

		// the operator executes against the victim; a rogue connection that
		// skips hello must neither settle it nor inject timeline rows, and
		// must never surface an approval card of its own
		const promise = host.execute("victim", "VKWebAppGetUserInfo", {});
		const rogue = new FakeChannel();
		host.addChannel(rogue);
		host.handleMessage(rogue, events("victim", [tapSend(1)]));
		host.handleMessage(rogue, {
			v: PROTOCOL_VERSION,
			t: "exec-result",
			execId: 1,
			clientId: "victim",
			ok: true,
			payload: { forged: true },
		});

		expect(host.store.snapshotEvents()).toHaveLength(0);
		expect(host.pendingApprovals()).toHaveLength(0);
		host.timelineHub.flush();
		expect(host.store.snapshotEvents()).toHaveLength(0);
		// the pending exec survives the forgery attempt (times out later)
		const rogueClosed = rogue.closed;
		expect(rogueClosed).toBe(false); // parked silently, invisible
		void promise;
	});

	it("an exec-result settles only on the connection the execute was routed to", async () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const victim = new FakeChannel();
		host.addChannel(victim);
		host.handleMessage(victim, hello(info("c1")));
		const attacker = new FakeChannel();
		host.addChannel(attacker);
		host.handleMessage(attacker, hello(info("c2")));

		const promise = host.execute("c1", "VKWebAppGetUserInfo", {});
		const request = victim.sent.find(m => m.t === "execute") as { execId: number };
		expect(attacker.sent).toHaveLength(0); // routed to the owner only

		// the attacker forges a settlement for the victim's execId
		host.handleMessage(attacker, {
			v: PROTOCOL_VERSION,
			t: "exec-result",
			execId: request.execId,
			clientId: "c1",
			ok: true,
			payload: { forged: true },
		});
		// ...and so does the victim's own connection (the genuine answer)
		host.handleMessage(victim, {
			v: PROTOCOL_VERSION,
			t: "exec-result",
			execId: request.execId,
			clientId: "c1",
			ok: true,
			payload: { response: [] },
		});
		await expect(promise).resolves.toEqual({ status: "ok", payload: { response: [] } });
	});

	it("an admitted connection reports events only under its own clientId", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const phone = new FakeChannel();
		host.addChannel(phone);
		host.handleMessage(phone, hello(info("phone")));
		const tablet = new FakeChannel();
		host.addChannel(tablet);
		host.handleMessage(tablet, hello(info("tablet")));

		host.handleMessage(phone, events("tablet", [tapSend(1)])); // cross-client injection
		host.handleMessage(phone, events("phone", [tapSend(2)])); // own identity, fine
		host.timelineHub.flush();

		const rows = host.store.snapshotEvents();
		expect(rows).toHaveLength(1);
		expect(rows[0]).toMatchObject({ clientId: "phone", name: "VKWebAppInit" });
	});

	it("one connection, one identity: a later hello may not re-claim a different id", () => {
		const host = new InspectHost();
		host.setGateEnabled(false);
		const channel = new FakeChannel();
		host.addChannel(channel);
		host.handleMessage(channel, hello(info("c1")));
		host.handleMessage(channel, hello(info("c2"))); // identity swap attempt

		expect(host.store.listClients().map(c => c.clientId)).toEqual(["c1"]);
	});

	it("a second connection claiming a live client's id is closed, not bound", () => {
		const host = new InspectHost();
		const victim = new FakeChannel();
		host.addChannel(victim);
		host.handleMessage(victim, hello(info("c1")));
		host.approve(host.pendingApprovals()[0].requestId, true);

		const claimant = new FakeChannel();
		host.addChannel(claimant);
		host.handleMessage(claimant, hello(info("c1", { sessionId: "rogue" })));

		expect(claimant.closed).toBe(true); // the claim dies, not the incumbent
		expect(victim.closed).toBe(false);
		// the victim's history survived (no claimant-triggered purge)
		const promise = host.execute("c1", "VKWebAppInit", {});
		const request = victim.sent.find(m => m.t === "execute");
		expect(request).toMatchObject({ clientId: "c1" });
		void promise;
	});

	it("caps the number of simultaneously parked connections", () => {
		const host = new InspectHost(); // gate ON
		for (let i = 0; i < 24; i++) {
			const channel = new FakeChannel();
			host.addChannel(channel);
			host.handleMessage(channel, hello(info(`c-${i}`)));
			expect(channel.closed).toBe(false);
		}
		const overflow = new FakeChannel();
		host.addChannel(overflow);
		expect(overflow.closed).toBe(true); // no admission capacity left
	});
});
