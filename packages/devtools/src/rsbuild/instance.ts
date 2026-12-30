import { isDeepStrictEqual } from "node:util";
import { initDevframe, type DevframeInstance } from "devframe/initiate";
import type { McpSetting } from "devframe/types";
import { stopStatusUpdates, vkmaDevframe, withInitiator } from "../node/definition.ts";

type Settings = { allowedOrigins: false | readonly string[]; mcp: McpSetting; initiator?: boolean };

interface CachedInstance {
	settings: Settings;
	instance: Promise<DevframeInstance>;
	users: number;
	retireTimer?: ReturnType<typeof setTimeout>;
}

const RESTART_GRACE_MS = 15_000;
const global = globalThis as typeof globalThis & {
	__vkmaRsbuildInstances__?: Map<string, CachedInstance>;
};
const instances = (global.__vkmaRsbuildInstances__ ??= new Map());

export function getDevframeInstance(
	root: string,
	base: string,
	options: Settings,
): Promise<DevframeInstance> {
	const key = JSON.stringify([root, base]);
	const previous = instances.get(key);
	const settings: Settings = {
		initiator: options.initiator === true,
		allowedOrigins: options.allowedOrigins && [...options.allowedOrigins],
		mcp:
			typeof options.mcp === "object"
				? {
						...options.mcp,
						allowedOrigins: options.mcp.allowedOrigins && [
							...options.mcp.allowedOrigins,
						],
					}
				: options.mcp,
	};
	if (previous && isDeepStrictEqual(previous.settings, settings)) {
		return previous.instance;
	}

	const start = async () => {
		if (previous) {
			clearTimeout(previous.retireTimer);
			const old = await previous.instance;
			await closeInstance(old);
		}
		const instance = initDevframe(
			settings.initiator ? withInitiator(frame => frame) : vkmaDevframe,
			{
				base,
				// Rsbuild leaves the upgrade handling to a separate WS port.
				ws: { sidecar: true },
				allowedOrigins: settings.allowedOrigins,
				mcp: settings.mcp,
			},
		);
		try {
			await instance.ready;
		} catch (error) {
			await closeInstance(instance);
			throw error;
		}
		return instance;
	};
	const instance = start().catch(error => {
		if (instances.get(key)?.instance === instance) {
			instances.delete(key);
		}
		throw error;
	});
	instances.set(key, { settings, instance, users: 0 });
	return instance;
}

async function closeInstance(instance: DevframeInstance): Promise<void> {
	void instance.context.then(stopStatusUpdates, () => {});
	await instance.close();
}

export async function acquireDevframeInstance(root: string, base: string, options: Settings) {
	const instance = getDevframeInstance(root, base, options);
	const key = JSON.stringify([root, base]);
	const entry = instances.get(key);
	if (entry === undefined) {
		throw new Error("Missing Rsbuild devtools instance");
	}
	clearTimeout(entry.retireTimer);
	entry.users++;
	let released = false;
	return {
		instance: await instance,
		release: () => {
			if (released) {
				return;
			}
			released = true;
			if (--entry.users !== 0 || instances.get(key) !== entry) {
				return;
			}
			// A quick restart reuses the side-car and history. A final stop
			// in a long-lived Node process releases the socket and store.
			entry.retireTimer = setTimeout(() => {
				instances.delete(key);
				void instance.then(closeInstance).catch(error => {
					console.warn("[vkma] could not close the Rsbuild devtools instance:", error);
				});
			}, RESTART_GRACE_MS);
			entry.retireTimer.unref?.();
		},
	};
}
