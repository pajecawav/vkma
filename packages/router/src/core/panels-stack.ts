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
	if (key === undefined && !overlay && !prev.keys && !prev.overlays) {
		return { entries, cursor: at };
	}
	const keys = branch ? (prev.keys ?? []).slice(0, prev.cursor + 1) : [...(prev.keys ?? [])];
	while (keys.length <= at) {
		keys.push(null);
	}
	keys[at] = key ?? null;
	const overlays = branch
		? (prev.overlays ?? []).slice(0, prev.cursor + 1)
		: [...(prev.overlays ?? [])];
	while (overlays.length <= at) {
		overlays.push(false);
	}
	overlays[at] = overlay;
	return { entries, cursor: at, keys, overlays };
}

function viewOf(panel: string): string {
	const slash = panel.indexOf("/");
	return slash < 0 ? "" : panel.slice(0, slash);
}

/** A gap after reload may hide a different view. Never preview or swipe across it. */
function* panelSteps(state: PanelsStackState) {
	const current = state.entries[state.cursor];
	if (!current) {
		return;
	}
	const view = viewOf(current);
	let last: string | undefined;
	for (let i = state.cursor; i >= 0; i--) {
		const panel = state.entries[i];
		if (!panel || viewOf(panel) !== view) {
			break;
		}
		if ((i === state.cursor || !state.overlays?.[i]) && panel !== last) {
			yield { panel, index: i };
			last = panel;
		}
	}
}

/** VKUI `View.history`: contiguous panels without overlays or repeated coordinates. */
export function panelsHistoryOf(state: PanelsStackState): string[] {
	return Array.from(panelSteps(state), step => step.panel).toReversed();
}

/** Skip overlays and same-panel parameter changes to the panel VKUI previews. */
export function previousPanelIndex(state: PanelsStackState): number | null {
	for (const step of panelSteps(state)) {
		if (step.index !== state.cursor) {
			return step.index;
		}
	}
	return null;
}
