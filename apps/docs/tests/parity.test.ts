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
			["create-vk-mini-app/index.html", "https://vkma.dev/create-vk-mini-app/"],
			["en/create-vk-mini-app/index.html", "https://vkma.dev/en/create-vk-mini-app/"],
			["publish-vk-html5-game/index.html", "https://vkma.dev/publish-vk-html5-game/"],
			["en/publish-vk-html5-game/index.html", "https://vkma.dev/en/publish-vk-html5-game/"],
			["mcp/index.html", "https://vkma.dev/mcp/"],
			["en/mcp/index.html", "https://vkma.dev/en/mcp/"],
		] as const) {
			const h = head(page(rel));
			expect(h, rel).toContain(`<link rel="canonical" href="${canonical}">`);
			for (const lang of ["ru", "en", "x-default"]) {
				expect(h, rel).toContain(`<link rel="alternate" hreflang="${lang}"`);
			}
		}
	});

	it("points link previews at the right image for each guide and locale", () => {
		for (const [rel, image] of [
			["index.html", "og.png"],
			["en/bridge/index.html", "og.png"],
			["create-vk-mini-app/index.html", "og/create-vk-mini-app.png"],
			["en/create-vk-mini-app/index.html", "og/en-create-vk-mini-app.png"],
			["publish-vk-html5-game/index.html", "og/publish-vk-html5-game.png"],
			["en/publish-vk-html5-game/index.html", "og/en-publish-vk-html5-game.png"],
			["mcp/index.html", "og/mcp.png"],
			["en/mcp/index.html", "og/en-mcp.png"],
		]) {
			const h = head(page(rel));
			expect(h, rel).toContain(
				`<meta property="og:image" content="https://vkma.dev/${image}">`,
			);
			expect(h, rel).toContain(
				`<meta name="twitter:image" content="https://vkma.dev/${image}">`,
			);
			expect(existsSync(join(dist, image)), image).toBe(true);
		}
	});

	it("keeps the custom 404 pages out of search", () => {
		for (const rel of ["404.html", "en/404.html"]) {
			const h = head(page(rel));
			expect(h, rel).toContain('<meta name="robots" content="noindex">');
			expect(h, rel).not.toContain('rel="canonical"');
		}
	});

	it("declares one site name on the domain homepage", () => {
		const script = /<script type="application\/ld\+json">([^<]+)<\/script>/g;
		const websites = (rel: string) =>
			[...head(page(rel)).matchAll(script)]
				.map(([, json]) => JSON.parse(json))
				.filter(schema => schema["@type"] === "WebSite");
		expect(websites("index.html")).toEqual([
			{
				"@context": "https://schema.org",
				"@type": "WebSite",
				name: "vkma.dev",
				url: "https://vkma.dev/",
			},
		]);
		for (const rel of every.filter(rel => rel !== "index.html")) {
			expect(websites(rel), rel).toEqual([]);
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
	it("shows the same localized package trail to readers and search engines", () => {
		for (const [prefix, label, docs, current] of [
			["", "Хлебные крошки", "Документация", "События и подписки"],
			["en/", "Breadcrumb", "Documentation", "Events and subscriptions"],
		]) {
			const html = page(`${prefix}bridge/events/index.html`);
			const trail = html.match(
				new RegExp(`<nav[^>]+aria-label="${label}"[^>]*>.*?</nav>`, "s"),
			)?.[0];
			const paths = [`/${prefix}`, `/${prefix}bridge/`, `/${prefix}bridge/events/`];
			expect(trail).toContain(`href="https://vkma.dev${paths[0]}"`);
			expect(trail).toContain(`href="https://vkma.dev${paths[1]}"`);
			expect(trail).toMatch(new RegExp(`aria-current="page"[^>]*>${current}</span>`));

			const json = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)?.[1];
			expect(JSON.parse(json ?? "null")).toEqual({
				"@context": "https://schema.org",
				"@type": "BreadcrumbList",
				itemListElement: [docs, "bridge", current].map((name, index) => ({
					"@type": "ListItem",
					position: index + 1,
					name,
					item: `https://vkma.dev${paths[index]}`,
				})),
			});
		}
		for (const rel of [
			"index.html",
			"en/bridge/index.html",
			"create-vk-mini-app/index.html",
			"404.html",
		]) {
			expect(page(rel), rel).not.toContain('"@type":"BreadcrumbList"');
		}
	});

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
		expect(afterNav).toContain('sessionStorage.getItem("vkma-nav-open")');
		expect(afterNav).toContain('sessionStorage.getItem("vkma-nav-folded")');
		expect(afterNav).toContain("vkma-nav-scroll:");
		const groups = html.match(/role="tablist"/g)?.length ?? 0;
		expect(groups).toBeGreaterThan(0);
		expect(html.match(/localStorage\.getItem\("vkma-pm"\)/g)?.length).toBe(groups);
		// and it is a classic script: a module never blocks the parser
		for (const match of html.matchAll(/<script([^>]*)>try\{/g)) {
			expect(match[1]).not.toContain("type=");
		}
	});

	it("the first contents entry is marked before the script runs", () => {
		const html = page("bridge/index.html");
		const toc = html.slice(html.indexOf('<aside class="toc"'), html.indexOf("</aside>"));
		// the scroll-spy would light it up a frame late otherwise
		expect(toc.match(/aria-current="true"/g)?.length).toBe(1);
		expect(toc.indexOf('aria-current="true"')).toBeLessThan(toc.indexOf("</li>"));
	});

	it("the sticky columns start where they stick", () => {
		// a sticky box may only move inside its row, and the row is short
		// while the article streams in: without the margin the tree is drawn
		// higher than where it ends up. Both columns hang from the header's
		// hairline, so there is no margin to keep
		const css = readFileSync(new URL("../src/styles/shell.css", import.meta.url), "utf8");
		const header = 57; // .top-in's 56px and the header's hairline
		for (const [selector, top] of [
			[".island-nav", 57],
			[".toc", 57],
		] as const) {
			const block = css.slice(css.indexOf(`${selector} {`));
			const declarations = block.slice(0, block.indexOf("}"));
			expect(declarations, selector).toContain(`top: ${top}px;`);
			expect(declarations, selector).toContain(`margin-top: ${top - header}px;`);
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
		const html = page("devtools/index.html");
		expect(html).toContain('<span class="code-name">vite.config.ts</span>');
		expect(html).not.toContain("// vite.config.ts");

		const tunnel = page("tunnel/node-api/index.html");
		expect(tunnel).toContain('<span class="code-name">tunnel.mts</span>');
	});

	it("shows the HTML file name above the highlighted code in both locales", () => {
		for (const rel of [
			"publish-vk-html5-game/index.html",
			"en/publish-vk-html5-game/index.html",
		]) {
			const figure = page(rel).match(/<figure[^>]+data-lang="html"[\s\S]*?<\/figure>/)?.[0];
			expect(figure, rel).toContain('<span class="code-name">index.html</span>');
			const code = figure?.match(/<code>[\s\S]*?<\/code>/)?.[0];
			expect(code, rel).toContain("--shiki-dark:");
			expect(code, rel).toMatch(/<span style="[^"]+">button<\/span>/);
			expect(code, rel).not.toContain("index.html");
		}
	});
});
