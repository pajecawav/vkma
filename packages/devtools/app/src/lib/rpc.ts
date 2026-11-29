import { defineRpcFunction } from "devframe";
import { connectDevframe } from "devframe/client";
import { useCallback, useEffect, useRef, useState } from "react";
import type {
	ClientStatus,
	DevtoolsSnapshot,
	ExecResult,
	WireEvent,
} from "../../../src/shared/protocol.ts";
import { absorbEvents, type SnapshotFloor } from "./absorb.ts";

export type ConnectionStatus =
	| "connecting"
	| "connected"
	| "unauthorized"
	| "disconnected"
	| "error";

type RpcClient = Awaited<ReturnType<typeof connectDevframe>>;

/** A `vkma`-scoped client: auto-prefixed ids, its own rpc surface. */
function scopeVkma(rpc: RpcClient) {
	return rpc.scope("vkma");
}
type ScopedClient = ReturnType<typeof scopeVkma>;

export interface VkmaConnection {
	status: ConnectionStatus;
	events: WireEvent[];
	clients: ClientStatus[];
	/** Last connection-level or RPC error message, reset on a healthy status. */
	lastError?: string;
	requestAuthCode: () => Promise<void>;
	submitAuthCode: (code: string) => Promise<boolean>;
	execute: (
		clientId: string,
		name: string,
		params: Record<string, unknown> | undefined,
	) => Promise<ExecResult>;
	/** Registry hygiene: removes the given offline clients (live ones are
	 * skipped server-side). @returns the ids actually removed. */
	deleteClients: (clientIds: string[]) => Promise<string[]>;
	reconnect: () => void;
}

export function useVkma(embeddedClientId?: string): VkmaConnection {
	const [status, setStatus] = useState<ConnectionStatus>("connecting");
	const [events, setEvents] = useState<WireEvent[]>([]);
	const [clients, setClients] = useState<ClientStatus[]>([]);
	const [lastError, setLastError] = useState<string | undefined>(undefined);
	const scopedRef = useRef<ScopedClient | undefined>(undefined);
	const rpcRef = useRef<RpcClient | undefined>(undefined);
	const [nonce, setNonce] = useState(0);

	const reconnect = useCallback(() => {
		setStatus("connecting");
		setLastError(undefined);
		setNonce(n => n + 1);
	}, []);

	useEffect(() => {
		let disposed = false;
		// A fresh client per effect run; the devframe client does not
		// reconnect on its own. Tracked so cleanup closes it: without
		// close() every reconnect() would leak the previous WebSocket.
		let liveClient: RpcClient | undefined;

		void connectDevframe({
			// Above the store's 60s exec timeout so a slow execute
			// resolves with { status: "timeout" } instead of rejecting.
			callTimeout: 70_000,
		}).then(client => {
			if (disposed) {
				client.close?.();
				return;
			}
			liveClient = client;
			rpcRef.current = client;
			const scoped = scopeVkma(client);
			scopedRef.current = scoped;

			scoped.rpc.register(
				defineRpcFunction({
					name: "on-clients",
					type: "event",
					handler: (next: ClientStatus[]) => {
						setClients(
							embeddedClientId
								? next.filter(client => client.clientId === embeddedClientId)
								: next,
						);
					},
				}) as never,
			);
			scoped.rpc.register(
				defineRpcFunction({
					name: "on-session-reset",
					type: "event",
					// A client's page reloaded; its previous history is dead.
					handler: (payload: { clientId: string }) => {
						setEvents(prev =>
							prev.filter(event => event.clientId !== payload.clientId),
						);
					},
				}) as never,
			);

			// The timeline streams ('connected' only happens once trust is
			// in, so subscription failures on the unauthorized path are
			// irrelevant; startReader is idempotent and re-invoked by the
			// status listener when the panel completes the OTP flow).
			let readerStarted = false;
			let floor: SnapshotFloor = { runId: "", seq: 0 };
			const call = scoped.rpc.call as (name: string, ...args: unknown[]) => Promise<unknown>;
			const startReader = async () => {
				if (readerStarted || disposed) {
					return;
				}
				readerStarted = true;
				// State first: the timeline channel id is run-scoped (the
				// devframe instance survives dev-server restarts, its replay
				// window must never mix store epochs), so the reader needs
				// `runId` before subscribing. The snapshot is the ring, the
				// single source of truth, and it lands in the state as is;
				// chunks written between the snapshot and the subscribe arrive
				// through the replay window, and the (runId, seq) dedupe absorbs
				// the overlap. That window remembers what the ring purged since
				// (a reload's session reset), so its replay is floored at the
				// snapshot's high-water mark: what the ring dropped stays dead.
				// The snapshot replaces the state outright for the same reason:
				// what a previous connection of this panel still holds and the
				// ring no longer does, is gone too.
				const state = (await call("state")) as DevtoolsSnapshot;
				if (disposed) {
					return;
				}
				// a pre-epoch node answers without the mark: no floor then
				floor = { runId: state.runId, seq: state.lastSeq ?? 0 };
				setClients(
					embeddedClientId
						? state.clients.filter(client => client.clientId === embeddedClientId)
						: state.clients,
				);
				setEvents(state.events);
				const streamId = embeddedClientId
					? (
							(await call("subscribe", {
								clientId: embeddedClientId,
							})) as { streamId: string }
						).streamId
					: "live";
				const reader = scoped.rpc.streaming.subscribe<WireEvent>(
					// Fully qualified on purpose: qualifyName() passes names that
					// already contain `:` through unscoped, and the bare
					// `timeline:<runId>` would never reach `vkma:timeline:<runId>`.
					`vkma:timeline:${state.runId}`,
					streamId,
				);
				void (async () => {
					for await (const event of reader) {
						if (disposed) {
							return;
						}
						setEvents(prev => absorbEvents(prev, [event], floor));
					}
				})().catch(() => {
					// transport dropped; the devframe client does not reconnect
					// on its own, the panel shows the gate and reconnect() makes
					// a fresh client (and reader)
				});
			};

			if (client.status === "connected") {
				void startReader();
			}
			client.events.on("connection:status", (next: string) => {
				if (next === "connected") {
					setLastError(undefined);
					void startReader();
				}
				setStatus(next as ConnectionStatus);
			});

			client.events.on("connection:error", (error: Error) => {
				setLastError(error.message);
			});
			client.events.on("rpc:error", (error: Error, method: string) => {
				setLastError(`${method}: ${error.message}`);
			});
		});

		return () => {
			disposed = true;
			scopedRef.current = undefined;
			rpcRef.current = undefined;
			// The devframe client never reconnects on its own: without an
			// explicit close every reconnect() leaks the previous WebSocket.
			liveClient?.close?.();
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [nonce]);

	const requestAuthCode = useCallback(async () => {
		await rpcRef.current?.requestAuthCode();
	}, []);

	const submitAuthCode = useCallback(async (code: string) => {
		const rpc = rpcRef.current;
		if (!rpc) {
			return false;
		}
		return rpc.requestTrustWithCode(code);
	}, []);

	const execute = useCallback<VkmaConnection["execute"]>(async (clientId, name, params) => {
		const scoped = scopedRef.current;
		if (!scoped) {
			throw new Error("not connected");
		}
		const call = scoped.rpc.call as (name: string, ...args: unknown[]) => Promise<ExecResult>;
		return call("execute", { clientId, name, params });
	}, []);

	const deleteClients = useCallback<VkmaConnection["deleteClients"]>(async clientIds => {
		const scoped = scopedRef.current;
		if (!scoped) {
			throw new Error("not connected");
		}
		const call = scoped.rpc.call as (name: string, ...args: unknown[]) => Promise<string[]>;
		return call("delete-clients", { clientIds });
	}, []);

	return {
		status,
		events,
		clients,
		lastError,
		requestAuthCode,
		submitAuthCode,
		execute,
		deleteClients,
		reconnect,
	};
}
