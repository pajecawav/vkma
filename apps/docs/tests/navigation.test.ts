// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { PACKAGES } from "../sections.mjs";
import { applyNavState } from "../src/lib/state";

function menus(path: string) {
	const html = readFileSync(join(import.meta.dirname, "../dist", path, "index.html"), "utf8");
	// Skip the head: happy-dom would try to load the site's stylesheets.
	const page = new DOMParser().parseFromString(html.slice(html.indexOf("<body")), "text/html");
	return page.querySelectorAll("nav.nav");
}

it.each(["/", "/en/"])("links each package index once, outside its disclosure (%s)", prefix => {
	const trees = menus(`${prefix}bridge/`);
	expect(trees).toHaveLength(2);
	for (const nav of trees) {
		expect(nav.querySelectorAll(".grp-name")).toHaveLength(PACKAGES.length);
		for (const dir of PACKAGES) {
			const links = nav.querySelectorAll(`a[href="${prefix}${dir}/"]`);
			expect(links).toHaveLength(1);
			const link = links[0];
			expect(link.textContent).toBe(dir);
			expect(link.closest("details")).toBeNull();
			const group = link.nextElementSibling;
			expect(group?.matches(`details[data-package="${dir}"]`)).toBe(true);
			expect(group?.querySelector("summary")?.getAttribute("aria-label")).toContain(dir);
			expect(group?.hasAttribute("open")).toBe(dir === "bridge");
		}
		expect(nav.querySelector('[aria-current="page"]')?.textContent).toBe("bridge");
	}
});

it.each(["bridge", "bridge/events"])("restores open groups and explicit folds on /%s/", path => {
	const nav = menus(path)[0];
	const open = () =>
		[...nav.querySelectorAll<HTMLDetailsElement>("details[open]")].map(
			group => group.dataset.package,
		);
	expect(nav.querySelector('[aria-current="page"]')?.getAttribute("href")).toBe(`/${path}/`);
	applyNavState(nav, ["router"], []);
	expect(open()).toEqual(["bridge", "router"]);
	applyNavState(nav, ["router"], ["bridge"]);
	expect(open()).toEqual(["router"]);
});
