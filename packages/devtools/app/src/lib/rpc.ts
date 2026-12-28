import { defineRpcFunction } from "devframe";
import { connectDevframe } from "devframe/client";
import { useCallback, useEffect, useRef, useState } from "react";
import { EXEC_RPC_TIMEOUT_MS } from "../../../src/shared/protocol.ts";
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
		sessionId?: string,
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
			callTimeout: EXEC_RPC_TIMEOUT_MS,
		}).then(client => {
			if (disposed) {
				client.close?.();
				return;
			}
			liveClient = client;
			rpcRef.current = client;
			const scoped = scopeVkma(client);
			scopedRef.current = scoped;

			let ready = false;
			let subscribing = false;
			let floor: SnapshotFloor = { runId: "", seq: 0 };
			const pending: (() => void)[] = [];
			const onLive = (apply: () => void) => {
				if (disposed) {
					return;
				}
				if (ready) {
					apply();
				} else if (pending.length < 500) {
					pending.push(apply);
				}
			};
			scoped.rpc.register(
				defineRpcFunction({
					name: "on-clients",
					type: "event",
					handler: (next: ClientStatus[]) => onLive(() => setClients(next)),
				}) as never,
			);
			scoped.rpc.register(
				defineRpcFunction({
					name: "on-events",
					type: "event",
					handler: (batch: WireEvent[]) =>
						onLive(() => setEvents(prev => absorbEvents(prev, batch, floor))),
				}) as never,
			);
			scoped.rpc.register(
				defineRpcFunction({
					name: "on-session-reset",
					type: "event",
					handler: ({ clientId }: { clientId: string }) =>
						onLive(() =>
							setEvents(prev => prev.filter(event => event.clientId !== clientId)),
						),
				}) as never,
			);

			const call = scoped.rpc.call as (name: string, ...args: unknown[]) => Promise<unknown>;
			const subscribe = async () => {
				if (subscribing || disposed) {
					return;
				}
				subscribing = true;
				try {
					const state = (await call("subscribe", {
						clientId: embeddedClientId ?? null,
					})) as DevtoolsSnapshot;
					if (disposed) {
						return;
					}
					floor = { runId: state.runId, seq: state.lastSeq };
					setClients(state.clients);
					setEvents(state.events);
					ready = true;
					for (const apply of pending.splice(0)) {
						apply();
					}
					setStatus("connected");
				} catch (error) {
					if (!disposed) {
						setLastError(error instanceof Error ? error.message : String(error));
						setStatus("error");
					}
				}
			};

			if (client.status === "connected") {
				void subscribe();
			}
			client.events.on("connection:status", (next: string) => {
				if (next === "connected") {
					setLastError(undefined);
					void subscribe();
				} else {
					setStatus(next as ConnectionStatus);
				}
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
		// Reconnect deliberately starts a new session even when the scope is unchanged.
		// oxlint-disable-next-line react/exhaustive-effect-dependencies
	}, [nonce, embeddedClientId]);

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

	const execute = useCallback<VkmaConnection["execute"]>(
		async (clientId, name, params, sessionId) => {
			const scoped = scopedRef.current;
			if (!scoped) {
				throw new Error("not connected");
			}
			const call = scoped.rpc.call as (
				name: string,
				...args: unknown[]
			) => Promise<ExecResult>;
			return call("execute", { clientId, name, params, sessionId });
		},
		[],
	);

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
