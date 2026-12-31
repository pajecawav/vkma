// Prose-level touches that the Markdown itself should not carry: inline-code
// class, heading anchors, scrollable tables, and the home page's package index
// (built from its own "Пакеты" table — same facts, another setting).
import { readFileSync } from "node:fs";
import type { Element, ElementContent, Root as HastRoot } from "hast";
import { imageSize } from "image-size";
import { h, text, toText } from "../lib/hast";
import { t, type Locale, type Strings } from "../lib/i18n";
import { iconHast } from "../lib/icons";
import { walkHast } from "../lib/unist";

interface ProseFile {
	history?: string[];
}

const elements = (node: Element | ElementContent, tagName: string): Element[] =>
	node.type === "element"
		? node.children.filter(
				(child): child is Element => child.type === "element" && child.tagName === tagName,
			)
		: [];

function firstElement(node: Element, tagName: string): Element | null {
	for (const child of node.children) {
		if (child.type !== "element") {
			continue;
		}
		if (child.tagName === tagName) {
			return child;
		}
		const nested = firstElement(child, tagName);
		if (nested) {
			return nested;
		}
	}
	return null;
}

/** `Таблица: Менеджер, Команда` — the header row tells the tables on a page apart. */
function tableLabel(table: Element, word: string): string {
	const columns = elements(table, "thead")
		.flatMap(head => elements(head, "tr"))
		.flatMap(row => elements(row, "th"))
		.map(cell => toText(cell).trim())
		.filter(Boolean);
	return columns.length > 0 ? `${word}: ${columns.slice(0, 3).join(", ")}` : word;
}

function anchor(heading: Element, label: string): void {
	const id = heading.properties.id;
	if (typeof id !== "string" || !id) {
		return;
	}
	heading.children.push(
		h("a", { class: "hanchor", href: `#${id}`, ariaLabel: label, dataPagefindIgnore: "" }, [
			iconHast("anchor"),
		]),
	);
}

function packageIndex(table: Element): Element | null {
	const head = firstElement(table, "th");
	if (!head || !/^(Пакет|Package)$/.test(toText(head))) {
		return null;
	}
	const items: Element[] = [];
	for (const row of elements(table, "tbody").flatMap(body => elements(body, "tr"))) {
		const [name, description] = elements(row, "td");
		const link = name ? firstElement(name, "a") : null;
		if (!name || !description || !link) {
			continue;
		}
		const title = toText(link).trim();
		const href = link.properties.href;
		if (!title || typeof href !== "string") {
			continue;
		}
		items.push(
			h("li", {}, [
				h("a", { class: "pk", href }, [
					h("span", { class: "pk-name" }, [text(title)]),
					// whitespace between grid items: invisible, and it keeps the
					// words apart for text extractors (search index, readers)
					text("\n"),
					h("span", { class: "pk-desc" }, [text(toText(description).trim())]),
				]),
			]),
		);
	}
	return items.length ? h("ul", { className: ["pkg-index"] }, items) : null;
}

// One paragraph of screenshot images becomes a gallery. Markdown titles name
// the controls; alt text remains a description of the image in every format.
function screenshots(paragraph: Element, s: Strings): Element | undefined {
	const items = paragraph.children.filter(child => child.type !== "text" || child.value.trim());
	const slides: Element[] = [];
	const choices: Element[] = [];
	for (const item of items) {
		if (item.type !== "element" || item.tagName !== "img") {
			return;
		}
		const { src, alt, title } = item.properties;
		if (typeof src !== "string" || !/^\/screenshots\/(?:ru\/|en\/)?[\w-]+\.webp$/.test(src)) {
			return;
		}
		if (!alt || (items.length > 1 && !title)) {
			throw new Error(`Missing screenshot description or gallery label: ${src}`);
		}
		// Reserve the exact aspect ratio before lazy images load.
		const { width, height } = imageSize(
			readFileSync(new URL(`../../public${src}`, import.meta.url)),
		);
		const image = h("img", {
			src,
			alt,
			width,
			height,
			loading: slides.length || items.length === 1 ? "lazy" : "eager",
		});
		slides.push(
			h("a", { href: src, ariaLabel: `${s.enlarge}: ${alt}` }, [
				...(title ? [h("span", { class: "shot-name" }, [text(title)])] : []),
				image,
				iconHast("expand"),
			]),
		);
		if (items.length > 1 && title) {
			choices.push(
				h(
					"button",
					{ type: "button", ariaPressed: choices.length === 0 ? "true" : "false" },
					[h("span", { class: "shot-segment", ariaHidden: "true" }), text(title)],
				),
			);
		}
	}
	if (!slides.length) {
		return;
	}
	return h("figure", { class: "shots", ariaLabel: s.screenshots }, [
		...(choices.length
			? [h("div", { class: "shot-choices", dataPagefindIgnore: "" }, choices)]
			: []),
		h("div", { class: "shot-strip" }, slides),
	]);
}

/** Rehype plugin; runs after the highlighter, before Astro's own heading pass. */
export function rehypeProse() {
	return (tree: HastRoot, file: ProseFile): void => {
		const locale: Locale = /\/src\/content\/docs\/en\//.test(file.history?.[0] ?? "")
			? "en"
			: "ru";
		const s = t(locale);
		walkHast(tree, (parent, node, index) => {
			if (node.type !== "element") {
				return;
			}
			switch (node.tagName) {
				case "p":
					parent.children[index] = screenshots(node, s) ?? node;
					break;
				case "code":
					if (!(parent.type === "element" && parent.tagName === "pre")) {
						node.properties.className = ["ic"];
					}
					break;
				case "h2":
				case "h3":
					anchor(node, s.anchor);
					break;
				case "table": {
					const index_ = packageIndex(node);
					// focusable so a keyboard reader can scroll a wide table;
					// a focusable region needs a name, and one that is its own
					parent.children[index] =
						index_ ??
						h(
							"div",
							{
								className: ["table-wrap"],
								tabIndex: 0,
								role: "region",
								ariaLabel: tableLabel(node, s.table),
							},
							[node],
						);
					break;
				}
			}
		});
	};
}
