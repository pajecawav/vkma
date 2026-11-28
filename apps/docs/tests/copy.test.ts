// @vitest-environment happy-dom
// The copy button of every kind of code block must find its own code. The
// handler once looked in the code body alone, and a block with a file header —
// the button sits in the header there — copied nothing at all. Run `pnpm build`
// first: this reads the real markup of a built page.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copySource } from "../src/lib/copy-source";

// a plain path, not a URL object: the happy-dom URL is not Node's
const html = readFileSync(join(import.meta.dirname, "../dist/index.html"), "utf8");
const figures = [...html.matchAll(/<figure class="code[\s\S]*?<\/figure>/g)].map(match => match[0]);
const kindOf = (figure: string): string =>
	figure.includes("code-group") ? "tabs" : figure.includes("has-head") ? "file" : "plain";
const firstOfEachKind = new Map<string, string>();
for (const figure of figures) {
	const kind = kindOf(figure);
	if (!firstOfEachKind.has(kind)) {
		firstOfEachKind.set(kind, figure);
	}
}

const must = <T>(value: T | null | undefined): T => {
	if (value === null || value === undefined) {
		throw new Error("missing");
	}
	return value;
};

/** The figure as the page script leaves it: in a tab group one panel shown. */
function mount(figure: string, shown?: string): { button: HTMLElement; block: HTMLElement } {
	document.body.innerHTML = figure;
	const group = document.querySelector<HTMLElement>(".code-group");
	if (group && shown) {
		for (const panel of group.querySelectorAll<HTMLElement>("[role=tabpanel]")) {
			panel.hidden = panel.dataset.pm !== shown;
		}
	}
	return {
		button: must(document.querySelector<HTMLElement>("[data-copy]")),
		block: must(document.querySelector<HTMLElement>("figure.code")),
	};
}

const text = (button: HTMLElement): string | null => copySource(button)?.textContent ?? null;

describe("the copy button", () => {
	it.each([...firstOfEachKind])("finds the code of a %s block", (kind, figure) => {
		const { button, block } = mount(figure);
		expect(text(button)).toBe(must(block.querySelector("pre")).textContent);
	});

	it("stays out of the scroll in a block without a header", () => {
		// the code body scrolls sideways; a button inside it would travel with
		// the code instead of staying in the block's corner
		for (const figure of figures.filter(candidate => kindOf(candidate) === "plain")) {
			const { button } = mount(figure);
			expect(button.parentElement?.classList.contains("code")).toBe(true);
			expect(button.closest(".code-body")).toBeNull();
		}
	});

	it("copies the shown package manager's panel, never the whole group", () => {
		const { button } = mount(must(firstOfEachKind.get("tabs")), "bun");
		expect(text(button)).toMatch(/^\s*bun\s/);
	});
});
