import { DevtoolsStore } from "@vkma.dev/devtools/store";
import type { ClientStatus, DevtoolsState, ExecResult, WireEvent } from "@vkma.dev/protocol";
import {
	clientInfoSchema,
	executeInputSchema,
	looksLikeVkConnect,
	tapEventSchema,
	type VkConnectEnvelope,
	vkConnectEnvelopeSchema,
} from "@vkma.dev/protocol/schemas";
import { FAB_POSITION_STORAGE_KEY, normalizeFabPosition } from "@vkma.dev/ui/fab-position";
import { createClient, type InferNamespace, createHandler, initWERPC } from "werpc";
import { z } from "zod";
import type { TimelineUpdate } from "../panel/absorb.ts";
import { api } from "../shared/api.ts";
import { EnvelopeAttributor } from "./attribute.ts";
import { mountFab } from "./fab.ts";
import { createFrameHighlighter } from "./highlight.ts";
import { BatchedHub, Hub } from "./hub.ts";
import { SpyTracker } from "./spy.ts";

/**
 * The host script, the extension's "node side", running in the top frame
 * of every VK host page. Owns the event store (the very same DevtoolsStore
 * the devtools plugin runs on the dev server), the vk-connect sniffer for
 * spy-mode clients, and serves the `vkma` werpc namespace every surface of
 * the tab (FAB iframe, tab panel, side panel, frame collectors) talks to.
 */
const werpc = initWERPC();
const store = new DevtoolsStore();

const timelineBatch = new BatchedHub<WireEvent>(100);
const timelineHub = new Hub<TimelineUpdate>();
timelineBatch.subscribe(events => timelineHub.publish({ type: "events", events }));
const clientsHub = new Hub<ClientStatus[]>();
const executeHub = new Hub<{
	execId: number;
	clientId: string;
	name: string;
	params?: Record<string, unknown>;
}>();
/** Clicks inside mini app frames (the collectors report them); panels
 * flash the matching client card, the reverse of `locateClients`. */
const frameFocusHub = new Hub<{ clientId: string; ts: number }>();

/** The locate overlays drawn over the tab's mini app iframes. */
const highlighter = createFrameHighlighter(window.document);

const broadcastClients = () => {
	clientsHub.publish(store.listClients());
};

// --- spy pairing state ---------------------------------------------------------

/**
 * Spy-mode pairing (sniffed sends ↔ tap responses), see SpyTracker for
 * why synthesized ids draw from the negative space.
 */
const spy = new SpyTracker();
const attribution = new EnvelopeAttributor();

// --- the vk-connect sniffer ----------------------------------------------------

/** Our own execute sends ride the same wire; the sniffer must drop them. */
const EXT_REQUEST_ID_PREFIX = "__vkma_ext_";

/**
 * One app → host envelope enters the timeline, wherever it was seen: by
 * this window's own listener (the app is the top frame's child, as on
 * vk.com) or reported by the frame the app actually posts to (a game one
 * level down, as on OK: every frame but the top reports what its children
 * post into it, see frame/sniff.ts). vk-bridge's web transport always
 * targets `window.parent`, so that frame is always the app's parent.
 */
function ingestEnvelope(envelope: VkConnectEnvelope, origin: string, ts: number): void {
	const clientId = attribution.attribute(envelope.webFrameId, origin);
	if (clientId === undefined) {
		return; // no collector said hello from that origin: a relay, a frame with no collector — not ours
	}
	const client = store.getClient(clientId);
	if (client === undefined) {
		return;
	}
	if (client.bridge) {
		return; // direct mode: the page-world tap is authoritative, no doubles
	}
	const requestId = envelope.params["request_id"];
	if (typeof requestId === "string" && requestId.startsWith(EXT_REQUEST_ID_PREFIX)) {
		return; // the collector's own execute send; its tap already reports it
	}

	const wire = spy.synthesizeSend(clientId, envelope, ts);
	const stamped = store.pushEvents(clientId, [wire]);
	if (stamped.length > 0) {
		timelineBatch.pushMany(stamped);
	}
}

window.addEventListener("message", event => {
	const data: unknown = event.data;
	// The app's web transport posts the envelope to its parent; when that
	// is this window, every listener world sees it (the spy trick).
	// Self-posts (the host page talking to itself) and non-vk-connect
	// chatter are not mini app traffic.
	if (event.source === window || !looksLikeVkConnect(data)) {
		return;
	}
	const parsed = vkConnectEnvelopeSchema.safeParse(data);
	if (!parsed.success) {
		return;
	}
	ingestEnvelope(parsed.data, event.origin, Date.now());
});

/** What a frame below the top saw a child post into it (`vkma.sniffed`). */
const sniffedInputSchema = z.object({
	envelopes: z
		.array(
			z.object({
				envelope: vkConnectEnvelopeSchema,
				/** The sender's origin as the browser reported it to that frame. */
				origin: z.string().max(256),
				/** When the frame saw it (the report travels): the same bound as a tap's. */
				ts: tapEventSchema.shape.ts,
			}),
		)
		.max(100),
});

// --- the vkma namespace --------------------------------------------------------

const helloInputSchema = z.object({
	info: clientInfoSchema,
	/** The frame's `webFrameId` (VKWebAppSettings), which joins sniffed
	 * envelopes to their collector when the host assigned one. */
	webFrameId: z.string().optional(),
	origin: z.string(),
});

const execResultInputSchema = z.object({
	execId: z.number(),
	clientId: z.string(),
	ok: z.boolean(),
	payload: z.unknown().optional(),
});

const pushInputSchema = z.object({
	clientId: z.string(),
	events: z.array(tapEventSchema),
});

const handler = createHandler({
	namespace: "vkma",
	router: werpc.router({
		/** Full state snapshot (panels merge it with the live streams). */
		state: werpc.procedure.query((): DevtoolsState => ({
			runId: store.runId,
			events: store.snapshotEvents(),
			clients: store.listClients(),
		})),

		/** Live timeline: the buffered history first, then batches. */
		timeline: werpc.procedure.subscription(async function* ({ signal }) {
			yield* drainable<TimelineUpdate>(signal, timelineHub, () => [
				{ type: "snapshot", events: store.snapshotEvents() },
			]);
		}),

		/** The client registry, whenever its fingerprint changes. */
		clientsChanged: werpc.procedure.subscription(async function* ({ signal }) {
			yield* drainable(signal, clientsHub, () => []);
		}),

		/** Frame collectors receive executes routed to their client. */
		executeRequests: werpc.procedure.input(z.string()).subscription(async function* ({
			input,
			signal,
		}) {
			for await (const request of drainable(signal, executeHub, () => [])) {
				if (request.clientId === input) {
					yield request;
				}
			}
		}),

		/** Collector registration + heartbeat (same contract as the
		 * devtools collector's `vkma:hello`). */
		hello: werpc.procedure.input(helloInputSchema).mutation(({ input }) => {
			const { info, webFrameId, origin } = input;
			const previous = store.getClient(info.clientId);
			const sessionChanged = previous !== undefined && previous.sessionId !== info.sessionId;
			// Spy → direct flip: the page bridge's tap replays the whole page
			// load from scratch, so the spy-era reconstruction of the same
			// traffic (sniffed sends + the spy tap's events) must not survive
			// next to it as duplicates.
			const captureFlipped = previous !== undefined && !previous.bridge && info.bridge;
			const changed = store.touchClient(info);

			if (store.getClient(info.clientId) !== undefined) {
				attribution.prune(id => store.getClient(id) !== undefined);
				spy.prune(id => store.getClient(id) !== undefined);
				attribution.register(info.clientId, webFrameId, origin);
			}

			if (sessionChanged || captureFlipped) {
				// The page reloaded (or the direct tap took over): the old
				// history is dead everywhere and gets rebuilt from the replay.
				store.purgeEvents(info.clientId);
				spy.reset(info.clientId);
				// Drop unflushed rows; already queued batches precede the reset
				// on the same subscription.
				timelineBatch.discard(event => event.clientId === info.clientId);
				timelineHub.publish({ type: "reset", clientId: info.clientId });
				broadcastClients();
				return;
			}
			if (changed) {
				broadcastClients();
			}
		}),

		/** Tap events from a frame collector (both capture modes). */
		push: werpc.procedure.input(pushInputSchema).mutation(({ input }) => {
			const client = store.getClient(input.clientId);
			if (client === undefined) {
				return;
			}
			const out = input.events
				// `vk-connect` is the bridge's own transport chatter
				.filter(event => event.name !== "vk-connect")
				.map(event => (client.bridge ? event : spy.reclassify(input.clientId, event)));
			const stamped = store.pushEvents(input.clientId, out);
			if (stamped.length > 0) {
				timelineBatch.pushMany(stamped);
			}
		}),

		/** vk-connect envelopes a frame below the top saw a child post into
		 * it (an app nested one level down, as on OK). */
		sniffed: werpc.procedure.input(sniffedInputSchema).mutation(({ input }) => {
			for (const { envelope, origin, ts } of input.envelopes) {
				ingestEnvelope(envelope, origin, ts);
			}
		}),

		/** Panels execute through the store's timeout-guarded round-trip. */
		execute: werpc.procedure
			.input(executeInputSchema)
			.mutation(async ({ input }): Promise<ExecResult> => {
				const client = store.getClient(input.clientId);
				if (
					!client ||
					(input.sessionId !== undefined && input.sessionId !== client.sessionId)
				) {
					return { status: "no-client", clientId: input.clientId };
				}
				const { execId, promise } = store.beginExec();
				executeHub.publish({ execId, ...input });
				return promise;
			}),

		/** Collecters settle pending executes. */
		execResult: werpc.procedure.input(execResultInputSchema).mutation(({ input }) => {
			store.settleExec(input);
		}),

		/** The locate button: flash the client's iframe(s) on the page so
		 * the user can see which frame the card is. Resolves the clients
		 * against the registry; unknown ids no-op inside the highlighter
		 * (no frame to draw over). */
		locateClients: werpc.procedure
			.input(z.object({ clientIds: z.array(z.string()) }))
			.mutation(({ input }) => {
				const clients = input.clientIds
					.map(clientId => store.getClient(clientId))
					.filter(client => client !== undefined);
				highlighter.show(clients);
			}),

		/** A click landed inside a mini app frame (the frame's collector
		 * reports it); panels flash that client's card, the reverse
		 * locate. Throttled collector-side; the hub drops it when no
		 * surface is subscribed. */
		frameActivated: werpc.procedure
			.input(z.object({ clientId: z.string() }))
			.mutation(({ input }) => {
				frameFocusHub.publish({ clientId: input.clientId, ts: Date.now() });
			}),

		/** Live stream of frame activations for the card flash. */
		frameFocus: werpc.procedure.subscription(async function* ({ signal }) {
			yield* drainable(signal, frameFocusHub, () => []);
		}),

		/** Registry hygiene: remove offline entries (live skipped: a
		 * still-running collector would re-hello within a heartbeat
		 * anyway). The immediate broadcast keeps every surface in sync
		 * without waiting for the online-fingerprint timer. */
		deleteClients: werpc.procedure
			.input(z.object({ clientIds: z.array(z.string()) }))
			.mutation(({ input }) => {
				const removed = store.deleteClients(input.clientIds);
				if (removed.length > 0) {
					attribution.prune(id => store.getClient(id) !== undefined);
					spy.prune(id => store.getClient(id) !== undefined);
					broadcastClients();
				}
				return removed;
			}),
	}),
});

type VkmaHandler = typeof handler;

declare module "werpc" {
	interface WERPCNamespaces extends InferNamespace<VkmaHandler> {}
}

/**
 * Subscribe first, emit `initial()` immediately, then drain the queue;
 * pushes racing the initial snapshot may duplicate, which the panels
 * absorb by `seq` (same snapshot-vs-stream race as the devtools panel).
 */
async function* drainable<T>(
	signal: AbortSignal | undefined,
	hub: { subscribe: (listener: (value: T) => void) => () => void },
	initial: () => T[],
): AsyncGenerator<T> {
	const queue: T[] = [];
	let wake: (() => void) | undefined;
	let aborted = signal?.aborted ?? false;
	const unsubscribe = hub.subscribe(value => {
		queue.push(value);
		wake?.();
	});
	const abort = () => {
		aborted = true;
		queue.push(SENTINEL as T); // wake the drain loop; a bare `wake` could race
		wake?.();
	};
	signal?.addEventListener("abort", abort);
	try {
		for (const value of initial()) {
			yield value;
		}
		// `aborted` flips in the abort closure when the subscriber goes away
		// oxlint-disable-next-line eslint/no-unmodified-loop-condition
		while (!aborted) {
			if (queue.length === 0) {
				await new Promise<void>(resolve => {
					wake = resolve;
				});
				wake = undefined;
			}
			for (const value of queue.splice(0)) {
				if (value !== SENTINEL) {
					yield value;
				}
			}
		}
	} finally {
		signal?.removeEventListener("abort", abort);
		unsubscribe();
	}
}

const SENTINEL: unique symbol = Symbol("drain-end");

// --- surfaces -------------------------------------------------------------------

void (async () => {
	const client = createClient({ clientName: "host", scopeToTab: true });

	// The FAB needs its tab id for the panel URL; it also pre-enables the
	// tab-specific side panel so opening it later needs no user gesture.
	const tabId = await client.background.getTabId.query();
	if (tabId === null) {
		return;
	}
	await client.background.enableSidePanel.mutate().catch(() => {});

	// The placement preference is read BEFORE mounting (the FAB first
	// appears at its saved spot) and followed live afterwards: any panel
	// surface edits it, every tab follows via storage.onChanged.
	const stored = await api.storage.local.get(FAB_POSITION_STORAGE_KEY).catch(() => undefined);
	const fab = mountFab({
		panelUrl: `${api.runtime.getURL("panel.html")}?tab=${tabId}`,
		position: normalizeFabPosition(stored?.[FAB_POSITION_STORAGE_KEY]),
	});

	api.storage.onChanged.addListener((changes, area) => {
		if (area === "local" && FAB_POSITION_STORAGE_KEY in changes) {
			fab.setPosition(normalizeFabPosition(changes[FAB_POSITION_STORAGE_KEY]?.newValue));
		}
	});

	// Two simultaneous panels is noise: the FAB yields to the side panel.
	client.background.sidePanelChanged.subscribe(undefined, {
		onData: ({ open }) => fab.setHidden(open),
	});

	// The registry's online/offline fingerprint flips on a timer, not on
	// hello, so broadcast it like the devtools node side does.
	let lastFingerprint = "";
	setInterval(() => {
		const fingerprint = store
			.listClients()
			.map(client => `${client.clientId}:${client.online ? 1 : 0}`)
			.join(",");
		if (fingerprint !== lastFingerprint) {
			lastFingerprint = fingerprint;
			broadcastClients();
		}
	}, 5_000);
})();
