import type { AnyRouter } from "@tanstack/react-router";
import { currentHrefOf } from "./history-location.ts";
import { looseRouteOf } from "./loose-route.ts";
import { MODAL_STATE_KEY, readPopoutState } from "./state-keys.ts";

export function hasModal(router: AnyRouter): boolean {
	return (
		new URL(currentHrefOf(router), "https://vkma.local").searchParams.has("modal") ||
		router.state.matches.some(
			match => looseRouteOf(router, match.routeId)?.options.staticData?.modal !== undefined,
		)
	);
}

/** Interpolated owning panel path, not a string truncation of the modal URL. */
export function modalPanelPath(router: AnyRouter): string {
	for (const match of router.state.matches.toReversed()) {
		if (looseRouteOf(router, match.routeId)?.options.staticData?.panel !== undefined) {
			return match.pathname;
		}
	}
	return router.state.location.pathname;
}

export function withoutGlobalModal(search: Record<string, unknown>): Record<string, unknown> {
	const { modal: _modal, ...rest } = search;
	return rest;
}

/** Shared by the navigator and headless VKUI host; never uses window.history. */
export function dismissModal(router: AnyRouter): void {
	if (!hasModal(router) || readPopoutState(router.state.location.state) !== undefined) {
		return;
	}
	if (router.history.canGoBack()) {
		router.history.back();
		return;
	}
	const state = { ...router.state.location.state } as Record<string, unknown>;
	delete state[MODAL_STATE_KEY];
	const url = new URL(currentHrefOf(router), "https://vkma.local");
	url.searchParams.delete("modal");
	void router.navigate({
		href: `${modalPanelPath(router)}${url.search}${url.hash}`,
		state: state,
		replace: true,
	});
}
