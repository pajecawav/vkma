import { existsSync, rmdirSync } from "node:fs";
import { renameSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { unified, rehypeHeadingIds } from "@astrojs/markdown-remark";
import sitemap from "@astrojs/sitemap";
import { defineConfig, fontProviders } from "astro/config";
import { aiFiles } from "./scripts/ai-endpoints.mjs";
import { rehypeProse } from "./src/plugins/rehype-prose";
import { remarkCodeBlocks } from "./src/plugins/remark-code-blocks";

// In production these are ordinary files added after Astro finishes.
function devAiFiles() {
	return {
		name: "vkma:dev-ai-files",
		hooks: {
			"astro:server:setup": ({ server }) => {
				server.middlewares.use((req, res, next) => {
					const path = req.url.split("?")[0].slice(1);
					if (!path.endsWith(".md") && !path.endsWith(".txt")) {
						return next();
					}
					const content = aiFiles().get(path);
					if (content === undefined) {
						return next();
					}
					const type = path.endsWith(".md") ? "text/markdown" : "text/plain";
					res.setHeader("Content-Type", `${type}; charset=utf-8`);
					res.end(content);
				});
			},
		},
	};
}

// The English 404 has to be a literal `en/404.html`: the hoster answers a
// missing `/en/…` path with the nearest 404.html, and the directory format
// would give it the Russian one at the root. Starlight only ever built the
// Russian page as a file.
function nested404() {
	return {
		name: "vkma:nested-404",
		hooks: {
			"astro:build:done": ({ dir }) => {
				const from = new URL("en/404/index.html", dir);
				if (!existsSync(from)) {
					return;
				}
				renameSync(from, new URL("en/404.html", dir));
				rmdirSync(dirname(fileURLToPath(from)));
			},
		},
	};
}

// The fonts are the Fontsource files the lockfile pins, pointed at directly:
// the fontsource provider would fetch "@latest" from a CDN at build time. Two
// subsets per family — every page mixes Latin and Cyrillic. `optional` keeps
// the text still: a font that is not there for the first paint (it is
// preloaded, so on anything but a cold, slow load it is) is not swapped in
// later; Astro derives a metric-matched fallback that stands in for it.
const LATIN =
	"U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const CYRILLIC = "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116";
const subsets = files => [
	{
		src: [files[0]],
		weight: "100 900",
		style: "normal",
		unicodeRange: [LATIN],
		display: "optional",
	},
	{
		src: [files[1]],
		weight: "100 900",
		style: "normal",
		unicodeRange: [CYRILLIC],
		display: "optional",
	},
];

export default defineConfig({
	site: "https://vkma.dev",
	fonts: [
		{
			name: "Inter Variable",
			cssVariable: "--font-inter",
			provider: fontProviders.local(),
			fallbacks: ["sans-serif"],
			options: {
				variants: subsets([
					"./node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2",
					"./node_modules/@fontsource-variable/inter/files/inter-cyrillic-opsz-normal.woff2",
				]),
			},
		},
		{
			name: "Geist Mono Variable",
			cssVariable: "--font-geist-mono",
			provider: fontProviders.local(),
			fallbacks: ["monospace"],
			options: {
				variants: subsets([
					"./node_modules/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2",
					"./node_modules/@fontsource-variable/geist-mono/files/geist-mono-cyrillic-wght-normal.woff2",
				]),
			},
		},
	],
	// hover-prefetch every link: navigations serve from the memory cache
	// instead of re-fetching, which shrinks the blank frame between loads
	prefetch: { prefetchAll: true, defaultStrategy: "hover" },
	// ru is the root locale (no prefix), en lives under /en/
	i18n: {
		defaultLocale: "ru",
		locales: ["ru", "en"],
		routing: { prefixDefaultLocale: false },
	},
	integrations: [
		sitemap({ i18n: { defaultLocale: "ru", locales: { ru: "ru", en: "en" } } }),
		nested404(),
		devAiFiles(),
	],
	markdown: {
		// code is highlighted inside remarkCodeBlocks (it owns the whole figure)
		syntaxHighlight: false,
		processor: unified({
			remarkPlugins: [remarkCodeBlocks],
			// heading ids come first so the prose plugin can anchor to them
			rehypePlugins: [rehypeHeadingIds, rehypeProse],
		}),
	},
});
