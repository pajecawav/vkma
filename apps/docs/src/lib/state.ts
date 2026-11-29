// State that has to hold for the first paint. Both functions are
// self-contained on purpose: the page inlines each one as a blocking classic
// script right after the markup it touches (Nav.astro, the code-blocks plugin),
// so nothing is drawn in one state and redrawn in another when the page script
// — a deferred module — gets around to it. The page script calls them again.

/** Opens and folds the navigation groups to the state the reader left them in,
 *  then keeps the current page in view inside a tree that scrolls. */
export function applyNavState(
	nav: ParentNode,
	opened: readonly string[],
	folded: readonly string[],
): void {
	for (const group of nav.querySelectorAll<HTMLDetailsElement>("details.grp")) {
		const name = group.querySelector(".grp-name")?.textContent ?? "";
		const current = group.querySelector('[aria-current="page"]') !== null;
		group.open = current ? !folded.includes(name) : opened.includes(name);
	}
	// The island is a scroller: a tree taller than the window scrolls inside
	// it, and the current page has to be in view from the first paint, not a
	// frame later when the page script runs. The drawer's tree is not clipped
	// by its own nav, so the check leaves it alone.
	const page = nav.querySelector<HTMLElement>('[aria-current="page"]');
	if (page && nav instanceof HTMLElement && nav.scrollHeight > nav.clientHeight) {
		const air = parseFloat(getComputedStyle(nav).paddingBottom) || 0;
		const below =
			page.getBoundingClientRect().bottom - (nav.getBoundingClientRect().bottom - air);
		if (below > 0) {
			nav.scrollTop += below;
		}
	}
}

/** Shows one package manager's panel of a code group — the preferred one if the
 *  group has it, else the first. */
export function applyPmState(group: ParentNode, preferred: string | null): void {
	const tabs = [...group.querySelectorAll<HTMLElement>('[role="tab"]')];
	const panels = [...group.querySelectorAll<HTMLElement>('[role="tabpanel"]')];
	const choice = tabs.some(tab => tab.dataset.pm === preferred)
		? preferred
		: (tabs[0]?.dataset.pm ?? null);
	for (const [index, tab] of tabs.entries()) {
		const on = tab.dataset.pm === choice;
		tab.setAttribute("aria-selected", String(on));
		tab.tabIndex = on ? 0 : -1;
		const panel = panels[index];
		if (panel) {
			panel.hidden = !on;
		}
	}
}
