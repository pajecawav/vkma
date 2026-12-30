import { fileURLToPath } from "node:url";
import { readFrames, type CallFrame } from "@vkma.dev/protocol";
import { defineDevframe, type DevframeNodeContext } from "devframe";
import {
	VKMA_RPC,
	type ClientInfo,
	type DevtoolsSnapshot,
	type ExecResult,
	type WireEvent,
} from "../shared/protocol.ts";
import { ExecResponders } from "./exec-responders.ts";
import { McpQueries, mcpSchemas, validate } from "./mcp-query.ts";
import { bounded, redact } from "./mcp-redact.ts";
import { DevtoolsStore } from "./store.ts";
import { EmbeddedSubscriptions, groupByClient } from "./subscriptions.ts";

const statusTimers = new WeakMap<DevframeNodeContext, ReturnType<typeof setInterval>>();

export function stopStatusUpdates(ctx: DevframeNodeContext): void {
	clearInterval(statusTimers.get(ctx));
	statusTimers.delete(ctx);
}

/**
 * The vkma devframe node side: event ring buffer, client registry and
 * execute routing. See PRODUCT.md for the product truth behind these names.
 */
export const vkmaDevframe = defineDevframe({
	id: "vkma",
	name: "VKMA Devtools",
	version: "0.0.0",
	packageName: "@vkma.dev/devtools",
	description: "VK Bridge event devtools for VK Mini Apps",
	homepage: "https://github.com/pajecawav/vkma",
	importMetaUrl: import.meta.url,
	clientAssets: fileURLToPath(new URL("../../dist-client", import.meta.url)),

	setup: setupDevtools(),
});

export function withInitiator(mapFrame: (frame: CallFrame) => CallFrame) {
	return { ...vkmaDevframe, setup: setupDevtools(mapFrame) };
}

function setupDevtools(mapFrame?: (frame: CallFrame) => CallFrame) {
	return (ctx: DevframeNodeContext) => {
		const store = new DevtoolsStore();
		// Execute results settle only for the session that registered the
		// client (see ExecResponders), bounded by the same registry.
		const execResponders = new ExecResponders();
		// Embedded panels (the FAB's `?client=` iframe) subscribe to one
		// client id; the node then delivers them only their own traffic via
		// targeted broadcasts instead of the full feed.
		const embedded = new EmbeddedSubscriptions();
		const mcp = new McpQueries(store);
		// NOTE: we register on the raw ctx.rpc rather than ctx.scope('vkma'):
		// scoped broadcasts carry no `filter`, and the embedded panel scoping
		// is built on broadcast filters. Wire names stay `vkma:*` in VKMA_RPC.

		const snapshot = (scope: string | undefined): DevtoolsSnapshot => ({
			runId: store.runId,
			lastSeq: store.lastSeq,
			events: store
				.snapshotEvents()
				.filter(event => scope === undefined || event.clientId === scope),
			clients: store
				.listClients()
				.filter(client => scope === undefined || client.clientId === scope),
		});

		const broadcastClients = () => {
			const clients = store.listClients();
			void ctx.rpc.broadcast({
				method: VKMA_RPC.onClients,
				args: [clients],
				optional: true,
				event: true,
				// the full registry only goes to sessions without a scope
				filter: client => embedded.receives(client.$meta, null),
			});
			for (const [clientId, scoped] of groupByClient(clients)) {
				void ctx.rpc.broadcast({
					method: VKMA_RPC.onClients,
					args: [scoped],
					optional: true,
					event: true,
					filter: client => embedded.receives(client.$meta, clientId),
				});
			}
		};

		const broadcastSessionReset = (clientId: string) => {
			void ctx.rpc.broadcast({
				method: VKMA_RPC.onSessionReset,
				args: [{ clientId }],
				optional: true,
				event: true,
				filter: client =>
					embedded.receives(client.$meta, null) ||
					embedded.receives(client.$meta, clientId),
			});
		};

		// Broadcast when a client's online flag flips (heartbeat every 5s,
		// online TTL 15s: a background tab's throttled heartbeat turns the
		// client offline instead of deleting it). Never holds the process.
		let onlineFingerprint = "";
		const statusTimer = setInterval(() => {
			execResponders.prune(clientId => store.getClient(clientId) !== undefined);
			const fingerprint = store
				.listClients()
				.map(client => `${client.clientId}:${client.online ? 1 : 0}`)
				.join(",");
			if (fingerprint !== onlineFingerprint) {
				onlineFingerprint = fingerprint;
				broadcastClients();
			}
		}, 5_000);
		statusTimer.unref?.();
		statusTimers.set(ctx, statusTimer);

		ctx.rpc.register({
			name: VKMA_RPC.hello,
			type: "event",
			handler: (payload: ClientInfo & { resumeKey: string }) => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (meta === undefined || embedded.has(meta) || !payload) {
					return;
				}
				const { resumeKey, ...info } = payload;
				if (
					typeof info.clientId !== "string" ||
					typeof resumeKey !== "string" ||
					!/^[0-9a-f]{64}$/.test(resumeKey) ||
					!execResponders.bind(meta, info.clientId, resumeKey)
				) {
					return;
				}
				const previous = store.getClient(info.clientId);
				const sessionChanged =
					previous !== undefined && previous.sessionId !== info.sessionId;
				const changed = store.touchClient(info);
				execResponders.prune(id => store.getClient(id) !== undefined);
				if (sessionChanged) {
					// The page reloaded: its previous session's history is dead
					// on every surface.
					store.purgeEvents(info.clientId);
					broadcastSessionReset(info.clientId);
				}
				if (changed) {
					broadcastClients();
				}
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.events,
			type: "event",
			handler: (payload: {
				clientId: string;
				events: Omit<WireEvent, "seq" | "clientId" | "runId">[];
			}) => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (
					meta === undefined ||
					!Array.isArray(payload?.events) ||
					execResponders.responderOf(payload.clientId) !== meta
				) {
					return;
				}
				for (const event of payload.events) {
					if (event?.initiator !== undefined) {
						const frames =
							mapFrame && event.kind === "send" && event.direction === "out"
								? readFrames(event.initiator)?.map(mapFrame)
								: undefined;
						if (frames) {
							event.initiator = frames;
						} else {
							delete event.initiator;
						}
					}
				}
				const stamped = store.pushEvents(payload.clientId, payload.events);
				if (stamped.length > 0) {
					void ctx.rpc.broadcast({
						method: VKMA_RPC.onEvents,
						args: [stamped],
						optional: true,
						event: true,
						filter: client =>
							embedded.receives(client.$meta, null) ||
							embedded.receives(client.$meta, payload.clientId),
					});
				}
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.subscribe,
			type: "query",
			// Bind before the snapshot; subsequent live batches use the same
			// filter. Stream ids are routable names, not an authorization check.
			handler: (payload: { clientId: string | null }) => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (
					meta === undefined ||
					(payload?.clientId !== null && typeof payload?.clientId !== "string") ||
					!embedded.bind(meta, payload.clientId)
				) {
					throw new Error("Invalid panel subscription");
				}
				return snapshot(embedded.scopeOf(meta));
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.state,
			type: "query",
			handler: (): DevtoolsSnapshot => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (meta !== undefined && !embedded.has(meta)) {
					throw new Error("Panel has not subscribed");
				}
				return snapshot(embedded.scopeOf(meta));
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.execResult,
			type: "event",
			handler: (report: {
				execId: number;
				clientId: string;
				ok: boolean;
				payload?: unknown;
			}) => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (meta !== undefined && execResponders.responderOf(report.clientId) === meta) {
					store.settleExec(report, meta);
				}
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.deleteClients,
			type: "action",
			// Registry hygiene only: live clients are skipped (see
			// DevtoolsStore.deleteClients), history is not touched.
			handler: (payload: { clientIds: string[] }) => {
				const meta = ctx.rpc.getCurrentRpcSession()?.meta;
				if (meta !== undefined && !embedded.receives(meta, null)) {
					return [];
				}
				const removed = store.deleteClients(payload?.clientIds ?? []);
				if (removed.length > 0) {
					broadcastClients();
				}
				return removed;
			},
		});

		ctx.rpc.register({
			name: VKMA_RPC.execute,
			type: "action",
			handler: runExecute,
		});

		ctx.agent.registerTool({
			id: VKMA_RPC.mcpListClients,
			description:
				"Start here: list connected mini app clients, session ids and sequence watermark. URLs and launch params are redacted.",
			safety: "read",
			inputSchema: mcpSchemas.list,
			handler: input =>
				mcp.list(input, embedded.scopeOf(ctx.rpc.getCurrentRpcSession()?.meta)),
		});
		ctx.agent.registerTool({
			id: VKMA_RPC.mcpWaitForEvents,
			description:
				"Wait without polling for one client's retained or future events after a sequence watermark. Pin runId/sessionId from list-clients. Query filters apply; timeout is not a bridge request timeout. Use nextAfterSeq to continue; reset/history-loss requires refreshing state. Maximum 30 seconds, 32 concurrent waits.",
			safety: "read",
			inputSchema: mcpSchemas.wait,
			handler: input =>
				mcp.wait(input, embedded.scopeOf(ctx.rpc.getCurrentRpcSession()?.meta)),
		});
		ctx.agent.registerTool({
			id: VKMA_RPC.mcpGetRequest,
			description:
				"Inspect a send by global requestSeq from query-events. Returns its paired same-client response, duration and bounded context. Pass runId/sessionId to detect stale targets. unanswered-observed means no retained response, not a confirmed timeout.",
			safety: "read",
			inputSchema: mcpSchemas.request,
			handler: input =>
				mcp.request(input, embedded.scopeOf(ctx.rpc.getCurrentRpcSession()?.meta)),
		});
		ctx.agent.registerTool({
			id: VKMA_RPC.mcpQueryEvents,
			description:
				"Search one client's retained bridge events, oldest first. Use literal query, exact name/kind/ok and inclusive timestamp bounds; payload previews opt in. Continue with the same filters and cursor; expired/reset requires a fresh query. History is bounded, not a recording.",
			safety: "read",
			inputSchema: mcpSchemas.query,
			handler: input =>
				mcp.query(input, embedded.scopeOf(ctx.rpc.getCurrentRpcSession()?.meta)),
		});

		// The execute twin is a plain agent tool, not an agent-flagged RPC:
		// devframe projects a single-payload RPC arg positionally, so the
		// MCP input schema would demand `{ arg0: … }` and flat input would
		// fail validation (DF0043). The explicit flat `inputSchema` wins
		// over the synthesized one, and the handler receives the caller's
		// input as-is, no positional conversion.
		ctx.agent.registerTool({
			id: VKMA_RPC.mcpExecute,
			title: "Execute a VK Bridge method",
			description:
				"Execute a VK Bridge method (e.g. VKWebAppGetUserInfo) on a connected mini app client and await its result. Client ids come from vkma:mcp-list-clients. Mutates the running app's bridge state, not files. Never automatically retry; output is redacted and bounded.",
			safety: "action",
			inputSchema: mcpSchemas.execute,
			examples: [
				{
					args: [{ clientId: "c3f…", name: "VKWebAppGetUserInfo" }],
					description: "Fetch the current user on the given client",
				},
			],
			handler: async (input: unknown) => {
				const value = validate(input, mcpSchemas.execute);
				return bounded(
					redact(
						await runExecute({
							clientId: value.clientId as string,
							name: value.name as string,
							params: value["params"] as Record<string, unknown> | undefined,
						}),
					),
				);
			},
		});

		async function runExecute(payload: {
			clientId: string;
			sessionId?: string;
			name: string;
			params?: Record<string, unknown>;
		}): Promise<ExecResult> {
			const meta = ctx.rpc.getCurrentRpcSession()?.meta;
			if (
				meta !== undefined &&
				!embedded.receives(meta, null) &&
				!embedded.receives(meta, payload.clientId)
			) {
				// an embedded session may only execute against its own client
				return { status: "forbidden", clientId: payload.clientId } as const;
			}
			const owner = execResponders.responderOf(payload.clientId);
			const client = store.getClient(payload.clientId);
			if (
				owner === undefined ||
				!client ||
				(payload.sessionId !== undefined && client.sessionId !== payload.sessionId)
			) {
				return { status: "no-client", clientId: payload.clientId } as const;
			}
			const { execId, promise } = store.beginExec(owner, payload.clientId);
			await ctx.rpc.broadcast({
				method: VKMA_RPC.clientExecute,
				args: [
					{
						execId,
						clientId: payload.clientId,
						name: payload.name,
						params: payload.params,
					},
				],
				optional: true,
				event: true,
				filter: client => client.$meta === owner,
			});
			return promise;
		}
	};
}

export default vkmaDevframe;
