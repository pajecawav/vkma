// What the move off Starlight must not lose: the SEO head, the locale wiring,
// the search index, the 404s and the code chrome. Run `pnpm build` first —
// these read dist/, which only exists after a build.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const dist = new URL("../dist", import.meta.url).pathname;
const page = (rel: string) => readFileSync(join(dist, rel), "utf8");
const head = (html: string) => html.slice(html.indexOf("<head>"), html.indexOf("</head>"));

/** @returns {string[]} every HTML page under dist (the 404 files included) */
function pages(dir = dist, prefix = ""): string[] {
	const out: string[] = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
		if (entry.isDirectory()) {
			if (entry.name === "pagefind" || entry.name === "_astro") {
				continue;
			}
			out.push(...pages(join(dir, entry.name), rel));
		} else if (rel.endsWith(".html")) {
			out.push(rel);
		}
	}
	return out;
}

const every = pages();

describe("head", () => {
	it("every page declares a locale and a title with the site name", () => {
		expect(every.length).toBeGreaterThan(70);
		for (const rel of every) {
			const html = page(rel);
			expect(html, rel).toMatch(/^<!doctype html><html lang="(ru|en)" dir="ltr"/i);
			expect(html, rel).toMatch(/<title>.+ \| vkma\.dev<\/title>/);
		}
	});

	it("links the canonical URL and both translations", () => {
		for (const [rel, canonical] of [
			["bridge/index.html", "https://vkma.dev/bridge/"],
			["en/bridge/index.html", "https://vkma.dev/en/bridge/"],
			["index.html", "https://vkma.dev/"],
			["en/index.html", "https://vkma.dev/en/"],
		] as const) {
			const h = head(page(rel));
			expect(h, rel).toContain(`<link rel="canonical" href="${canonical}">`);
			for (const lang of ["ru", "en", "x-default"]) {
				expect(h, rel).toContain(`<link rel="alternate" hreflang="${lang}"`);
			}
			expect(h, rel).toContain(
				'<meta property="og:image" content="https://vkma.dev/og.png">',
			);
		}
	});

	it("sets the theme before the first stylesheet loads (no flash)", () => {
		for (const rel of every) {
			const h = head(page(rel));
			const theme = h.indexOf("vkma-theme");
			expect(theme, rel).toBeGreaterThan(-1);
			expect(theme, rel).toBeLessThan(h.indexOf('rel="stylesheet"'));
		}
	});

	it("the sitemap lists every page with its hreflang alternates", () => {
		const xml = page("sitemap-0.xml");
		const locs = xml.match(/<loc>[^<]+<\/loc>/g) ?? [];
		// the 404 pages are not routes
		expect(locs.length).toBe(every.length - 2);
		expect(xml.match(/<xhtml:link rel="alternate" hreflang="en"/g)?.length).toBe(locs.length);
	});
});

describe("navigation between pages", () => {
	it("the language switch leads to the same page in the other locale", () => {
		expect(page("bridge/index.html")).toMatch(/class="iconbtn lang" href="\/en\/bridge\/"/);
		expect(page("en/bridge/index.html")).toMatch(/class="iconbtn lang" href="\/bridge\/"/);
		expect(page("index.html")).toMatch(/class="iconbtn lang" href="\/en\/"/);
		expect(page("en/index.html")).toMatch(/class="iconbtn lang" href="\/" /);
	});

	it("previous and next are the neighbours inside the package, never the page itself", () => {
		const next = (html: string) => html.match(/class="pl next" href="([^"]+)"/)?.[1];
		const prev = (html: string) => html.match(/class="pl prev" href="([^"]+)"/)?.[1];
		expect(prev(page("bridge/index.html"))).toBeUndefined();
		expect(next(page("bridge/index.html"))).toBe("/bridge/events/");
		expect(prev(page("bridge/tap/index.html"))).toBe("/bridge/instances/");
		expect(next(page("bridge/tap/index.html"))).toBe("/bridge/transports/");
		// the last page of a package has no next
		expect(next(page("bridge/transports/index.html"))).toBeUndefined();
	});
});

describe("first paint", () => {
	it("the navigation and the tab groups get their remembered state from a blocking script behind them", () => {
		const html = page("bridge/index.html");
		// a deferred module would be a frame late: the page would be drawn in
		// one state and redrawn in another
		const navEnd = html.indexOf("</nav>");
		const afterNav = html.slice(navEnd, html.indexOf("</script>", navEnd));
		expect(afterNav.startsWith("</nav><script>try{")).toBe(true);
		expect(afterNav).toContain('localStorage.getItem("vkma-nav-open")');
		const groups = html.match(/role="tablist"/g)?.length ?? 0;
		expect(groups).toBeGreaterThan(0);
		expect(html.match(/localStorage\.getItem\("vkma-pm"\)/g)?.length).toBe(groups);
		// and it is a classic script: a module never blocks the parser
		for (const match of html.matchAll(/<script([^>]*)>try\{/g)) {
			expect(match[1]).not.toContain("type=");
		}
	});
});

describe("fonts", () => {
	it("are preloaded and never swapped in after the first paint", () => {
		const h = head(page("index.html"));
		// two families, two subsets each
		expect(h.match(/<link rel="preload" href="[^"]+\.woff2" as="font"/g)?.length).toBe(4);
		expect(h.match(/font-display:optional/g)?.length).toBe(4);
		// the fallback stands in with the real font's line metrics
		expect(h).toContain("size-adjust:");
	});
});

describe("theme toggle", () => {
	it("renders both icons with the class the stylesheet picks by", () => {
		// the button shows the sun in the dark theme and the moon in the light one
		const html = page("index.html");
		expect(html).toMatch(/<svg class="i sun"/);
		expect(html).toMatch(/<svg class="i moon"/);
	});
});

describe("search", () => {
	it("is indexed per language next to the pages", () => {
		const files = readdirSync(join(dist, "pagefind"));
		expect(files).toContain("pagefind.js");
		expect(files.some(file => /^pagefind\.ru_.*\.pf_meta$/.test(file))).toBe(true);
		expect(files.some(file => /^pagefind\.en_.*\.pf_meta$/.test(file))).toBe(true);
	});
});

describe("404", () => {
	it("is a literal file for both locales", () => {
		// the hoster answers a missing path with the nearest 404.html
		expect(existsSync(join(dist, "404.html"))).toBe(true);
		expect(existsSync(join(dist, "en/404.html"))).toBe(true);
		expect(page("404.html")).toMatch(/<html lang="ru"/);
		expect(page("en/404.html")).toMatch(/<html lang="en"/);
	});
});

describe("code chrome", () => {
	it("turns the npm-plus-alternatives convention into package-manager tabs", () => {
		const html = page("bridge/index.html");
		expect(html).toContain('role="tablist"');
		expect(html.match(/role="tab"/g)?.length).toBe(4);
		for (const pm of ["npm", "pnpm", "yarn", "bun"]) {
			expect(html).toContain(`data-pm="${pm}"`);
		}
		// the highlighter splits the command into spans: compare as text
		const text = html.replace(/<[^>]+>/g, "");
		expect(text).toContain("pnpm add @vkma.dev/bridge");
		expect(text).not.toContain("# или:");
	});

	it("turns a file-name comment into the block header", () => {
		const html = page("index.html");
		expect(html).toContain('<span class="code-name">vite.config.ts</span>');
		expect(html).not.toContain("// vite.config.ts");
	});

	it("links the edit button at the source file", () => {
		expect(page("bridge/index.html")).toContain(
			'href="https://github.com/pajecawav/vkma/edit/master/apps/docs/src/content/docs/bridge/index.md"',
		);
	});
});
