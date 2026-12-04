import { isDeepStrictEqual } from "node:util";
import { initDevframe, type DevframeInstance } from "devframe/initiate";
import type { McpSetting } from "devframe/types";
import { stopStatusUpdates, vkmaDevframe } from "../node/definition.ts";

type Settings = { allowedOrigins: false | readonly string[]; mcp: McpSetting };

interface CachedInstance {
	settings: Settings;
	instance: Promise<DevframeInstance>;
}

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
			const old = await previous.instance;
			void old.context.then(stopStatusUpdates, () => {});
			await old.close();
		}
		const instance = initDevframe(vkmaDevframe, {
			base,
			// Rsbuild leaves the upgrade handling to a separate WS port.
			ws: { sidecar: true },
			...settings,
		});
		try {
			await instance.ready;
		} catch (error) {
			void instance.context.then(stopStatusUpdates, () => {});
			await instance.close();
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
	instances.set(key, { settings, instance });
	return instance;
}
