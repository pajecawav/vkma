// Behaviour shared by every page: theme, code copy, package-manager tabs,
// contents scroll-spy, the navigation drawer and the search dialog (Pagefind).
import { copySource } from "../lib/copy-source";
import { t, type Locale } from "../lib/i18n";
import { applyNavState, applyPmState } from "../lib/state";

/** One hit; its fields load lazily through `data()`. */
interface PagefindResult {
	id: number;
	data(): Promise<{
		url: string;
		excerpt?: string;
		sub_results?: { excerpt?: string }[];
		meta: { title?: string; description?: string };
	}>;
}

/** The module `/pagefind/pagefind.js` exports (written by the build). */
interface Pagefind {
	debouncedSearch(query: string): Promise<{ results: PagefindResult[] } | null>;
}

interface Row {
	url: string;
	title: string;
	section: string;
	excerpt?: string;
}

// a plain string, not a literal: the bundler must leave this import alone —
// the file only exists after `astro build`
const PAGEFIND_SRC = "/pagefind/pagefind.js";

const root = document.documentElement;
const ui = t(root.lang as Locale);
const $ = <T extends Element>(selector: string, scope: ParentNode = document): T | null =>
	scope.querySelector<T>(selector);
const $$ = <T extends Element>(selector: string, scope: ParentNode = document): T[] => [
	...scope.querySelectorAll<T>(selector),
];

/** Freezes the page under an open modal dialog and keeps the layout from
 *  jumping when the scrollbar goes away; released when the dialog closes.
 *  `scrollbar-gutter: stable` keeps the room where it is supported — padding
 *  it there would move the page a second time. */
function showModal(dialog: HTMLDialogElement): void {
	const scrollbar = window.innerWidth - root.clientWidth;
	const keepsGutter = CSS.supports("scrollbar-gutter", "stable");
	dialog.showModal();
	root.style.overflow = "hidden";
	root.style.paddingRight = !keepsGutter && scrollbar > 0 ? `${scrollbar}px` : "";
	dialog.addEventListener("close", () => root.style.removeProperty("overflow"), { once: true });
	dialog.addEventListener("close", () => root.style.removeProperty("padding-right"), {
		once: true,
	});
}

function store(
	key: string,
	value?: string,
	storage: "localStorage" | "sessionStorage" = "localStorage",
): string | null {
	try {
		if (value === undefined) {
			return window[storage].getItem(key);
		}
		window[storage].setItem(key, value);
	} catch {
		// storage is unavailable (private mode, blocked) — the site works without memory
	}
	return null;
}

const element = <T extends HTMLElement>(tag: string, className: string, content: string): T => {
	const node = document.createElement(tag);
	node.className = className;
	node.textContent = content;
	return node as T;
};

/* ---------------------------------------------------------------- theme */

function setTheme(next: string): void {
	root.dataset.theme = next;
	store("vkma-theme", next);
}

$$("[data-theme-toggle]").forEach(button =>
	button.addEventListener("click", () =>
		setTheme(root.dataset.theme === "dark" ? "light" : "dark"),
	),
);

// paper is printed in light ink whatever the screen says; print.css hides the frame
let screenTheme: string | undefined;
window.addEventListener("beforeprint", () => {
	screenTheme = root.dataset.theme;
	root.dataset.theme = "light";
});
window.addEventListener("afterprint", () => {
	if (screenTheme) {
		root.dataset.theme = screenTheme;
	}
});

/* ------------------------------------------------------------ keyboard */

const mac = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
$$("[data-kbd]").forEach(kbd => {
	kbd.textContent = `${mac ? "⌘" : "Ctrl"} K`;
});

/* ----------------------------------------------------------------- copy */

/** Puts text on the clipboard; true when it got there. The async API needs a
 *  secure context and the document's focus — otherwise the selection copy. */
async function copyText(text: string): Promise<boolean> {
	if (navigator.clipboard) {
		try {
			await navigator.clipboard.writeText(text);
			return true;
		} catch {
			// fall through to the selection copy
		}
	}
	const field = document.createElement("textarea");
	field.value = text;
	field.setAttribute("readonly", "");
	field.className = "clipboard-field";
	document.body.append(field);
	field.select();
	let copied = false;
	try {
		copied = document.execCommand("copy");
	} catch {
		copied = false;
	}
	field.remove();
	return copied;
}

/** Says the result for a moment: a check and "copied", or why not. */
function flash(button: HTMLElement, copied: boolean): void {
	if (!button.dataset.label) {
		button.dataset.label = button.getAttribute("aria-label") ?? "";
	}
	const state = copied ? "is-done" : "is-failed";
	const note = copied ? ui.copied : ui.copyFailed;
	button.classList.add(state);
	button.dataset.note = note;
	button.setAttribute("aria-label", note);
	window.setTimeout(
		() => {
			button.classList.remove(state);
			delete button.dataset.note;
			button.setAttribute("aria-label", button.dataset.label ?? "");
		},
		copied ? 1600 : 2400,
	);
}

$$<HTMLElement>("[data-copy]").forEach(button =>
	button.addEventListener("click", () => {
		const source = copySource(button);
		if (source) {
			void copyText(source.textContent ?? "").then(copied => flash(button, copied));
		}
	}),
);

/* -------------------------------------------------- package-manager tabs */

// WAI-ARIA tabs: roving tabindex, arrow keys, automatic activation.
// Without JS every panel stays visible. An inline script right behind each
// group has already shown the remembered choice; this keeps the interactions.
const savedPm = store("vkma-pm");

$$(".code-group").forEach(group => {
	const tabs = $$<HTMLElement>('[role="tab"]', group);
	const panels = $$<HTMLElement>('[role="tabpanel"]', group);

	const activate = (tab: HTMLElement, focus: boolean): void => {
		for (const other of tabs) {
			const on = other === tab;
			other.setAttribute("aria-selected", String(on));
			other.tabIndex = on ? 0 : -1;
		}
		for (const panel of panels) {
			panel.hidden = panel.id !== tab.getAttribute("aria-controls");
		}
		if (focus) {
			tab.focus();
		}
	};

	applyPmState(group, savedPm);

	for (const tab of tabs) {
		const pick = (): void => {
			activate(tab, false);
			if (tab.dataset.pm) {
				store("vkma-pm", tab.dataset.pm);
			}
		};
		tab.addEventListener("click", pick);
		tab.addEventListener("keydown", event => {
			const index = tabs.indexOf(tab);
			let next: HTMLElement | undefined;
			if (event.key === "ArrowRight") {
				next = tabs[(index + 1) % tabs.length];
			} else if (event.key === "ArrowLeft") {
				next = tabs[(index - 1 + tabs.length) % tabs.length];
			} else if (event.key === "Home") {
				next = tabs[0];
			} else if (event.key === "End") {
				next = tabs.at(-1);
			}
			if (next) {
				event.preventDefault();
				activate(next, true);
				if (next.dataset.pm) {
					store("vkma-pm", next.dataset.pm);
				}
			}
		});
	}
});

/* ------------------------------------------------------ navigation memory */

// What a reader does to the groups follows them across pages (for this tab):
// a group they opened stays open, one they folded stays folded — the current
// page's group included. Groups they never touched keep the default: the
// current page's group is open, the rest are folded. The island and the
// drawer carry the same tree, so they are kept in step.
const groups = $$<HTMLDetailsElement>("details.grp");
if (groups.length > 0) {
	const nameOf = (group: HTMLDetailsElement): string => group.dataset.package ?? "";
	const read = (key: string): Set<string> =>
		new Set((store(key, undefined, "sessionStorage") ?? "").split("\n").filter(Boolean));
	const opened = read("vkma-nav-open");
	const folded = read("vkma-nav-folded");
	const save = (): void => {
		store("vkma-nav-open", [...opened].join("\n"), "sessionStorage");
		store("vkma-nav-folded", [...folded].join("\n"), "sessionStorage");
	};
	// the island was already put in this state by the inline script behind its
	// markup; this is for the drawer, which is not rendered until opened
	for (const nav of $$<HTMLElement>(".nav")) {
		applyNavState(nav, [...opened], [...folded]);
	}
	// Following a package link opens its pages on arrival, even when the
	// reader previously folded that group. Reloads still respect a manual fold.
	for (const group of groups) {
		const link = group.parentElement?.querySelector<HTMLAnchorElement>(".grp-name");
		link?.addEventListener("click", event => {
			if (
				event.defaultPrevented ||
				event.ctrlKey ||
				event.metaKey ||
				event.shiftKey ||
				event.altKey
			) {
				return;
			}
			if (folded.delete(nameOf(group))) {
				save();
			}
		});
	}
	document.addEventListener(
		"toggle",
		event => {
			const group = event.target;
			if (!(group instanceof HTMLDetailsElement) || !group.classList.contains("grp")) {
				return;
			}
			const name = nameOf(group);
			(group.open ? opened : folded).add(name);
			(group.open ? folded : opened).delete(name);
			for (const other of groups) {
				if (other !== group && nameOf(other) === name) {
					other.open = group.open;
				}
			}
			save();
		},
		true,
	);
}

/* --------------------------------------------------- overflowing code */

// A code body wider than the block gets a fade on the side there is more on.
const codeBodies = $$<HTMLElement>(".code-body");
// The air a pre keeps after its last character is part of what the body
// scrolls through. A body overflows by no more than that while the code itself
// is in view — the scroll would uncover air only, and the block must not read
// as "there is more".
const airAfterCode = (): number[] =>
	codeBodies.map(
		body => parseFloat(getComputedStyle($<HTMLElement>("pre", body) ?? body).paddingRight) || 0,
	);
let air = airAfterCode();
const paintOverflow = (): void => {
	for (const [index, body] of codeBodies.entries()) {
		const more = body.scrollWidth - body.clientWidth > air[index];
		const start = more && body.scrollLeft > 1;
		const end = more && body.scrollLeft + body.clientWidth < body.scrollWidth - 1;
		body.closest(".code")?.setAttribute(
			"data-more",
			start && end ? "both" : start ? "start" : end ? "end" : "none",
		);
	}
};
for (const body of codeBodies) {
	body.addEventListener("scroll", paintOverflow, { passive: true });
}
// the air follows the block's padding, which is narrower on small screens
window.addEventListener("resize", () => {
	air = airAfterCode();
	paintOverflow();
});
paintOverflow();

/* --------------------------------------------------- contents scroll-spy */

const tocLinks = $$(".toc a[href^='#'], .toc-m a[href^='#']");
if (tocLinks.length > 0) {
	const wanted = new Set(tocLinks.map(link => link.getAttribute("href")?.slice(1)));
	const headings = $$(".prose [id]").filter(
		node => /^H[2-6]$/.test(node.tagName) && wanted.has(node.id),
	);
	let current: string | null = null;
	let jumpPending = true;
	let anchorScroll: number | null = null;

	const activeHeading = (): Element | undefined => {
		const height = root.clientHeight;
		const maxScroll = root.scrollHeight - height;
		const remaining = maxScroll - root.scrollTop;
		// scrollTop can be fractional while the two heights are rounded.
		const atBottom = remaining <= 1;
		let line = 120;

		// A jump can put several headings above the line or land at the same
		// bottom position as another jump. Honour the link until we scroll away.
		if (jumpPending) {
			anchorScroll = root.scrollTop;
			jumpPending = false;
		} else if (anchorScroll !== root.scrollTop) {
			anchorScroll = null;
		}
		const target = anchorScroll === null ? null : $(":target");
		if (target && headings.includes(target)) {
			const top = target.getBoundingClientRect().top;
			if (top >= 0 && (atBottom || top <= line)) {
				return target;
			}
		}
		const last = headings.at(-1);
		if (atBottom) {
			return root.scrollTop > 0 ? last : headings[0];
		}

		// Over the last screen of scrolling, lower the line towards the final
		// heading's resting position. Even headings that can never reach 120px
		// cross it in order. On a short page use only the available scroll.
		const range = Math.min(height, maxScroll);
		if (last && remaining < range) {
			const endLine = last.getBoundingClientRect().top - remaining;
			line += Math.max(0, endLine - line) * (1 - remaining / range);
		}
		return headings.findLast(h => h.getBoundingClientRect().top <= line) ?? headings[0];
	};

	const update = (): void => {
		const active = activeHeading()?.id ?? null;
		if (active === current) {
			return;
		}
		current = active;
		for (const link of tocLinks) {
			if (link.getAttribute("href") === `#${active}`) {
				link.setAttribute("aria-current", "true");
			} else {
				link.removeAttribute("aria-current");
			}
		}
	};

	let queued = false;
	const schedule = (): void => {
		if (queued) {
			return;
		}
		queued = true;
		requestAnimationFrame(() => {
			queued = false;
			update();
		});
	};
	window.addEventListener("scroll", schedule, { passive: true });
	window.addEventListener("resize", schedule);

	const onAnchor = (): void => {
		jumpPending = true;
		schedule();
	};
	window.addEventListener("pageshow", onAnchor);
	window.addEventListener("hashchange", onAnchor);
	// Following the same link again doesn't fire hashchange.
	for (const link of tocLinks) {
		link.addEventListener("click", onAnchor);
	}
	update();
}

/* --------------------------------------------------------------- drawer */

const drawer = $<HTMLDialogElement>("dialog[data-drawer]");
if (drawer) {
	$$("[data-drawer-open]").forEach(button =>
		button.addEventListener("click", () => {
			if (drawer.open) {
				return;
			}
			showModal(drawer);
			// If the current page is folded away, focus its package link.
			const page = $<HTMLElement>(".nl[aria-current='page']", drawer);
			const folded = page?.closest("details:not([open])");
			const start = folded
				? folded.parentElement?.querySelector<HTMLElement>(".grp-name")
				: page;
			(start ?? $<HTMLElement>("[data-drawer-close]", drawer))?.focus();
		}),
	);
	$$("[data-drawer-close]", drawer).forEach(button =>
		button.addEventListener("click", () => drawer.close()),
	);
	drawer.addEventListener("click", event => {
		// the backdrop is the dialog element itself
		if (event.target === drawer) {
			drawer.close();
		}
		const link = (event.target as Element | null)?.closest("a");
		if (link?.getAttribute("href")?.startsWith("#")) {
			drawer.close();
		}
	});
}

/* --------------------------------------------------------------- search */

const dialog = $<HTMLDialogElement>("dialog[data-search-dialog]");
if (dialog) {
	const input = $<HTMLInputElement>("input", dialog);
	const list = $<HTMLElement>(".sd-results", dialog);
	if (input && list) {
		const quick: Row[] = $$<HTMLElement>(".sd-r", list).map(item => ({
			url: item.dataset.url ?? "",
			title: $(".rt", item)?.textContent ?? "",
			section: $(".rs", item)?.textContent ?? "",
		}));
		let items: Row[] = [];
		let selected = 0;
		let api: Promise<Pagefind | null> | null = null;

		// Pagefind is a module the build writes next to the pages; it picks the
		// language index from <html lang>. In `astro dev` there is no index yet
		// and search says so.
		const load = (): Promise<Pagefind | null> =>
			(api ??= import(/* @vite-ignore */ PAGEFIND_SRC).then(
				(module: Partial<Pagefind>) =>
					module.debouncedSearch ? (module as Pagefind) : null,
				() => null,
			));

		const sectionOf = (url: string): string => {
			const parts = url
				.replace(/^https?:\/\/[^/]+/, "")
				.split("/")
				.filter(Boolean);
			if (parts[0] === "en") {
				parts.shift();
			}
			return parts[0] ?? "vkma.dev";
		};

		const paint = (): void => {
			$$(".sd-r", list).forEach((item, index) => {
				const on = index === selected;
				item.setAttribute("aria-selected", String(on));
				if (on) {
					// the input keeps the focus; it names the option in view
					input.setAttribute("aria-activedescendant", `sd-option-${index}`);
					item.scrollIntoView({ block: "nearest" });
				}
			});
		};

		const render = (rows: Row[]): void => {
			items = rows;
			selected = 0;
			list.replaceChildren(
				...rows.map((row, index) => {
					const item = document.createElement("li");
					item.className = "sd-r";
					item.id = `sd-option-${index}`;
					item.setAttribute("role", "option");
					item.setAttribute("aria-selected", "false");
					item.dataset.url = row.url;
					item.append(
						element("span", "rt", row.title),
						element("span", "rs", row.section),
					);
					if (row.excerpt) {
						// Pagefind's excerpt is build-time HTML of our own pages
						const excerpt = document.createElement("span");
						excerpt.className = "rd";
						excerpt.innerHTML = row.excerpt;
						item.append(excerpt);
					}
					return item;
				}),
			);
			paint();
		};

		const notice = (message: string): void => {
			items = [];
			list.replaceChildren(element("li", "sd-empty", message));
			input.removeAttribute("aria-activedescendant");
		};

		const run = async (query: string): Promise<void> => {
			const q = query.trim();
			if (!q) {
				return render(quick);
			}
			const pagefind = await load();
			if (!pagefind) {
				return notice(ui.searchHint);
			}
			// null: a newer query superseded this one — that one renders
			const response = await pagefind.debouncedSearch(q);
			if (response === null) {
				return;
			}
			if (response.results.length === 0) {
				return notice(ui.noResults);
			}
			const results = await Promise.all(response.results.map(result => result.data()));
			for (const result of results) {
				// Pagefind centres the top excerpt on its best sub-result, which
				// for some hits is not the one with the term: prefer a sub-result
				// that shows the match
				if (!result.excerpt?.includes("<mark>")) {
					const hit = result.sub_results?.find(sub => sub.excerpt?.includes("<mark>"));
					if (hit) {
						result.excerpt = hit.excerpt;
					}
				}
			}
			render(
				results.map(result => ({
					url: result.url,
					title: result.meta.title ?? result.url,
					section: sectionOf(result.url),
					excerpt: result.excerpt,
				})),
			);
		};

		const open = (): void => {
			if (!dialog.open) {
				showModal(dialog);
			}
			input.value = "";
			render(quick);
			input.focus();
			void load();
		};

		// the opening list is server-rendered: mark its first row like any other
		paint();
		$$("[data-search]").forEach(button => button.addEventListener("click", open));
		input.addEventListener("input", () => void run(input.value));
		list.addEventListener("click", event => {
			const item = (event.target as Element).closest<HTMLElement>(".sd-r");
			const url = item?.dataset.url;
			if (url) {
				location.href = url;
			}
		});
		list.addEventListener("pointermove", event => {
			const item = (event.target as Element).closest<HTMLElement>(".sd-r");
			if (!item) {
				return;
			}
			const index = items.findIndex(row => row.url === item.dataset.url);
			if (index >= 0 && index !== selected) {
				selected = index;
				paint();
			}
		});
		dialog.addEventListener("keydown", event => {
			if (event.key === "Escape") {
				// a search field clears itself on the first Escape and swallows the
				// close request: the dialog closes on the first press, as its hint says
				event.preventDefault();
				dialog.close();
			} else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
				event.preventDefault();
				if (items.length === 0) {
					return;
				}
				selected =
					(selected + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
				paint();
			} else if (event.key === "Enter") {
				const url = items[selected]?.url;
				if (url) {
					event.preventDefault();
					location.href = url;
				}
			}
		});
		dialog.addEventListener("click", event => {
			if (event.target === dialog) {
				dialog.close();
			}
		});
		document.addEventListener("keydown", event => {
			if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
				event.preventDefault();
				if (dialog.open) {
					dialog.close();
				} else {
					open();
				}
			}
		});
	}
}
