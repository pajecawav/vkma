/** Masked router locations contain logical state, not the physical entry stamp. */
export function historyIndexOf(router: {
	history: { location: { state: { __TSR_index?: number } } };
}): number {
	return router.history.location.state.__TSR_index ?? 0;
}

/**
 * Masked logical hash fields can also be reparsed without their "#" by
 * TanStack. Its stored canonical href is intact; use it for our replay and
 * overlay operations, but only when the router actually adopted the mask.
 */
interface LocationSnapshot {
	href: string;
	maskedLocation?: { state: { __tempLocation?: { href: string } } };
}

export function canonicalHrefOf(location: LocationSnapshot): string {
	return location.maskedLocation?.state.__tempLocation?.href ?? location.href;
}

export function currentHrefOf(router: { state: { location: LocationSnapshot } }): string {
	return canonicalHrefOf(router.state.location);
}

/** Match pathnames are encoded; location.pathname may already contain decoded params. */
export function matchPathOf(location: LocationSnapshot): string {
	return new URL(canonicalHrefOf(location), "https://vkma.local").pathname.replace(/\/$/, "");
}
