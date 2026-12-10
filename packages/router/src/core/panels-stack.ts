/**
 * Mirror of the browser history stack in terms of VKUI panel ids, indexed
 * by `router.history.location.state.__TSR_index` (the physical position in the history
 * stack). Replaces the old router's key-matching ViewHistory with direct
 * indexing. Pure. The React binding gates writes on the router's
 * `status === "idle"` (the location commit lands a render before match
 * resolution, so a naive write records the stale panel at the new index).
 */

export interface PanelsStackState {
	/** panel id per history index (null = unknown entry) */
	entries: Array<string | null>;
	/** current history index */
	cursor: number;
	/** Entry identity distinguishes a forward traversal from a new branch. */
	keys?: Array<string | null>;
	/** Overlay-only slots cannot become a panel swipe destination. */
	overlays?: boolean[];
}

export const initialPanelsStack = (): PanelsStackState => ({
	entries: [],
	cursor: -1,
});

/**
 * @param index `router.history.location.state.__TSR_index`, or null when the history entry
 *              carries no TanStack state (manual hash edit / foreign entry).
 * @param key Physical entry key; required to distinguish forward from a fresh push.
 */
export function applyLocation(
	prev: PanelsStackState,
	index: number | null,
	panel: string,
	key?: string,
	overlay = false,
): PanelsStackState {
	const at = index ?? prev.cursor + 1;
	const forward = key !== undefined && prev.keys?.[at] === key;
	const branch = at > prev.cursor && !forward;
	const entries = branch ? prev.entries.slice(0, prev.cursor + 1) : [...prev.entries];
	while (entries.length <= at) {
		entries.push(null);
	}
	entries[at] = panel;
	if (key === undefined) {
		return { entries, cursor: at };
	}
	const keys = branch ? (prev.keys ?? []).slice(0, prev.cursor + 1) : [...(prev.keys ?? [])];
	while (keys.length <= at) {
		keys.push(null);
	}
	keys[at] = key;
	const overlays = branch
		? (prev.overlays ?? []).slice(0, prev.cursor + 1)
		: [...(prev.overlays ?? [])];
	while (overlays.length <= at) {
		overlays.push(false);
	}
	overlays[at] = overlay;
	return { entries, cursor: at, keys, overlays };
}

/**
 * VKUI `View.history`: the current contiguous view segment, with repeated
 * coordinates (overlays and same-panel param changes) collapsed. Physical
 * indexes remain in entries so the swipe can reach the panel it previews.
 */
export function panelsHistoryOf(state: PanelsStackState): string[] {
	const out: string[] = [];
	const current = state.entries[state.cursor];
	const view = (panel: string) => (panel.includes("/") ? panel.split("/")[0] : "");
	for (let i = state.cursor; i >= 0; i--) {
		const panel = state.entries[i];
		if (panel) {
			if (current && view(panel) !== view(current)) {
				break;
			}
			if ((i === state.cursor || !state.overlays?.[i]) && out[0] !== panel) {
				out.unshift(panel);
			}
		}
	}
	return out;
}

/** Skip overlays and same-panel parameter changes to the panel VKUI previews. */
export function previousPanelIndex(state: PanelsStackState): number | null {
	const current = state.entries[state.cursor];
	for (let i = state.cursor - 1; i >= 0; i--) {
		const panel = state.entries[i];
		if (panel && panel !== current && !state.overlays?.[i]) {
			return panelsHistoryOf(state).length > 1 ? i : null;
		}
	}
	return null;
}
