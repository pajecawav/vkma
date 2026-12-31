// The sidebar tree, its order and prev/next. `sections.mjs` is the single
// source of package order — the same file shapes llms.txt.
import { getCollection, type CollectionEntry } from "astro:content";
import { PACKAGES, START } from "../../sections.mjs";
import { bareId, localeOf, localize, pathOf, sectionOf, urlOf } from "./docs";
import { t, type Locale } from "./i18n";

export type Doc = CollectionEntry<"docs">;

export type NavItem =
	| { type: "link"; entry: Doc; label: string }
	| { type: "group"; dir: string; entry: Doc; children: Doc[] };

export const allDocs = (): Promise<Doc[]> => getCollection("docs");

/** 404 pages are routed by `src/pages/404.astro`, not by the rest route. */
export const isPage = (entry: Doc): boolean => bareId(entry.id) !== "404";

export const homeId = (locale: Locale): string => (locale === "en" ? "en" : "index");

export function navFor(entries: Doc[], locale: Locale): NavItem[] {
	const home = entries.find(entry => entry.id === homeId(locale));
	if (!home) {
		throw new Error(`docs: no home page for the "${locale}" locale`);
	}
	const pages = entries.filter(
		entry => entry !== home && isPage(entry) && localeOf(entry.id) === locale,
	);
	const sorted = (dir: string): Doc[] =>
		pages
			.filter(entry => sectionOf(bareId(entry.id)) === dir)
			.toSorted(
				(a, b) => a.data.sidebar.order - b.data.sidebar.order || a.id.localeCompare(b.id),
			);
	return [
		{
			type: "link",
			entry: home,
			label: locale === "en" ? (START.translations?.en ?? START.label) : START.label,
		},
		...START.guides.flatMap(id => {
			const entry = pages.find(page => bareId(page.id) === id);
			return entry ? [{ type: "link" as const, entry, label: navLabel(entry) }] : [];
		}),
		...PACKAGES.map(dir => {
			const entries = sorted(dir);
			const entry = entries.find(page => bareId(page.id) === dir);
			if (!entry) {
				throw new Error(`docs: no index for "${dir}" in the "${locale}" locale`);
			}
			const children = entries.filter(page => page.id !== entry.id);
			return { type: "group" as const, dir, entry, children };
		}),
	];
}

/** The page's neighbours inside its own sidebar group. */
export function neighbours(nav: NavItem[], entry: Doc): { prev: Doc | null; next: Doc | null } {
	const group = nav.find(
		item => item.type === "group" && item.dir === sectionOf(bareId(entry.id)),
	);
	if (!group || group.type !== "group") {
		return { prev: null, next: null };
	}
	// by id: getCollection hands out fresh objects, so identity never holds
	const pages = [group.entry, ...group.children];
	const index = pages.findIndex(page => page.id === entry.id);
	return { prev: pages[index - 1] ?? null, next: pages[index + 1] ?? null };
}

/** The sidebar's short name, else the title. */
export const navLabel = (entry: Doc): string => entry.data.sidebar.label || entry.data.title;

export const entryPath = (entry: Doc): string => pathOf(entry.id);

export function breadcrumbsFor(nav: NavItem[], entry: Doc) {
	const locale = localeOf(entry.id);
	const section = sectionOf(bareId(entry.id));
	const sectionId = localize(locale, section);
	if (entry.id === sectionId) {
		return [];
	}

	const group = nav.find(item => item.type === "group" && item.dir === section);
	if (group?.type !== "group") {
		return [];
	}

	return [
		{ name: t(locale).docs, url: urlOf(homeId(locale)) },
		{ name: group.dir, url: urlOf(sectionId) },
		{ name: navLabel(entry), url: urlOf(entry.id) },
	];
}

export interface QuickLink {
	href: string;
	title: string;
	section: string;
}

/** The start page and every package index — the search dialog's opening list. */
export function quickLinks(nav: NavItem[]): QuickLink[] {
	return nav.map(item => ({
		href: entryPath(item.entry),
		title: item.entry.data.title,
		section: item.type === "link" ? "vkma.dev" : item.dir,
	}));
}

/** The same page in the other locale, if it exists. */
export const translation = (entries: Doc[], entry: Doc): Doc | null =>
	entries.find(other => other.id !== entry.id && bareId(other.id) === bareId(entry.id)) ?? null;
