import type { VkBridgeLike } from "./bridge-like.ts";

/**
 * Auto swipe-back management: the native gesture
 * (`VKWebAppEnableSwipeBack` / `VKWebAppSetSwipeSettings { history }`) is
 * enables EXIT on the first entry and disables it deeper in local history,
 * where VKUI owns in-app panel swipes. Unsupported
 * platforms (web) answer with error code 6; that is silenced, like the old
 * router did.
 *
 * Two manual layers on top of the automatic decision:
 * - `enabled: false` is a hard opt-out. The gesture is never enabled
 *   (an app that drives the gesture itself, or none at all);
 * - `setOverride(boolean)` replaces the native exit
 *   automatic decision while set; `null` returns to it.
 */

export interface SwipeBackManagerOptions {
	bridge: VkBridgeLike;
	history: {
		location: { state?: { __TSR_index?: number } };
		subscribe(listener: () => void): () => void;
	};
	/**
	 * Hard opt-out: the native gesture is never enabled, whatever the
	 * history position or an override says. Default `true`.
	 */
	enabled?: boolean;
	/** Standard mini apps use SetSwipeSettings; internal VK apps use Enable/DisableSwipeBack. */
	appType?: "standard" | "internal";
}

export function createSwipeBackManager(options: SwipeBackManagerOptions): {
	destroy: () => void;
	/** Manual override. `null` returns to the automatic decision. */
	setOverride: (enabled: boolean | null) => void;
} {
	let lastEnabled: boolean | null = null;
	let override: boolean | null = null;

	const sync = (): void => {
		const index = options.history.location.state?.__TSR_index;
		const auto = index === undefined ? false : index === 0;
		const enabled = options.enabled === false ? false : (override ?? auto);
		if (enabled === lastEnabled) {
			return;
		}
		lastEnabled = enabled;
		if (options.appType !== "internal") {
			void options.bridge
				.send("VKWebAppSetSwipeSettings", { history: enabled })
				.catch(() => {});
		} else {
			void options.bridge
				.send(enabled ? "VKWebAppEnableSwipeBack" : "VKWebAppDisableSwipeBack")
				.catch(() => {});
		}
	};

	sync();
	const unsubscribe = options.history.subscribe(sync);
	const manager = {
		setOverride: (enabled: boolean | null): void => {
			override = enabled;
			sync();
		},
	};
	return {
		setOverride: manager.setOverride,
		destroy: () => {
			unsubscribe();
		},
	};
}
