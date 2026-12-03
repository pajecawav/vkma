// State that has to hold for the first paint. These functions are
// self-contained on purpose: the page inlines each one as a blocking classic
// script right after the markup it touches (Nav.astro, the code-blocks plugin),
// so nothing is drawn in one state and redrawn in another when the page script
// — a deferred module — gets around to it.

/** Opens and folds the navigation groups to the state the reader left them in. */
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
}

/** Restore the desktop sidebar without taking over document scroll restoration. */
export function restoreNavScroll(nav: HTMLElement, locale: string): void {
	const key = `vkma-nav-scroll:${locale}`;
	const entryPosition: unknown = history.state?.[key];
	const navigation = performance.getEntriesByType("navigation")[0] as
		| PerformanceNavigationTiming
		| undefined;
	let saved = entryPosition;
	// Reload can snapshot history.state before the old page saves its position.
	if (navigation?.type === "reload" || !Number.isFinite(saved)) {
		try {
			const stored = sessionStorage.getItem(key);
			if (stored !== null && Number.isFinite(Number(stored))) {
				saved = Number(stored);
			}
		} catch {
			// Storage may be disabled.
		}
	}

	function restoreWhenVisible(): void {
		if (nav.clientHeight === 0) {
			return;
		}
		window.removeEventListener("resize", restoreWhenVisible);
		if (typeof saved === "number" && Number.isFinite(saved)) {
			nav.scrollTop = saved;
			return;
		}
		// On a fresh visit, reveal the current page without scrolling the article.
		const page = nav.querySelector<HTMLElement>('[aria-current="page"]');
		if (page && nav.scrollHeight > nav.clientHeight) {
			const air = parseFloat(getComputedStyle(nav).paddingBottom) || 0;
			const below =
				page.getBoundingClientRect().bottom - (nav.getBoundingClientRect().bottom - air);
			if (below > 0) {
				nav.scrollTop += below;
			}
		}
	}
	if (nav.clientHeight === 0) {
		window.addEventListener("resize", restoreWhenVisible);
	} else {
		restoreWhenVisible();
	}

	window.addEventListener("pagehide", () => {
		// A hidden desktop sidebar reports zero; don't replace its saved position.
		if (nav.clientHeight === 0) {
			return;
		}
		const position = nav.scrollTop;
		try {
			history.replaceState({ ...history.state, [key]: position }, "");
		} catch {
			// A browser may reject changes to an entry while leaving it.
		}
		try {
			sessionStorage.setItem(key, String(position));
		} catch {
			// Storage may be disabled.
		}
	});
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
