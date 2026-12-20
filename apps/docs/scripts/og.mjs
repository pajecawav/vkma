/**
 * Renders the default and guide social preview cards into public/.
 *
 *   pnpm og
 *
 * After changing the templates or guide card copy, rerun and commit the PNGs.
 * tests/og.test.ts checks that they match the source.
 *
 * Both of the card's fonts come from the @fontsource-variable package the
 * site itself loads, so the card and the pages cannot drift apart. The
 * subtitle takes Inter at its text optical size, the title at its display
 * one (the opsz file). The roster is set in takumi's built-in Geist.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { render } from "takumi-js";
import { guideCards, ogImagePath } from "../src/lib/og-cards.mjs";

export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;

const interFile = name =>
	readFile(new URL(import.meta.resolve(`@fontsource-variable/inter/files/${name}.woff2`)));

/** The card as PNG bytes. */
export async function renderOgImage() {
	return renderCard(await readFile(new URL("./og.html", import.meta.url), "utf8"));
}

async function renderCard(html) {
	return render(html, {
		width: OG_WIDTH,
		height: OG_HEIGHT,
		fonts: [
			{ name: "Inter", data: await interFile("inter-latin-wght-normal") },
			{ name: "Inter", data: await interFile("inter-cyrillic-wght-normal") },
			{ name: "Inter Display", data: await interFile("inter-latin-opsz-normal") },
		],
	});
}

const svgSrc = async path =>
	`data:image/svg+xml;base64,${(await readFile(new URL(path, import.meta.url))).toString("base64")}`;

export async function renderGuideOgImage({ art, title: [titleTop, titleBottom], subtitle }) {
	const [template, logoSrc, artSrc] = await Promise.all([
		readFile(new URL("./og-guide.html", import.meta.url), "utf8"),
		svgSrc("../public/favicon.svg"),
		svgSrc(`./og-${art}.svg`),
	]);
	const fields = { art, logoSrc, artSrc, titleTop, titleBottom, subtitle };
	// All substitutions come from the checked-in card definitions, not from Markdown.
	return renderCard(template.replace(/\{\{(\w+)\}\}/g, (_, field) => fields[field]));
}

// Run as a script (`node scripts/og.mjs`), not when imported by the test.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
	await writeFile(new URL("../public/og.png", import.meta.url), await renderOgImage());
	await mkdir(new URL("../public/og/", import.meta.url), { recursive: true });
	for (const [id, card] of guideCards) {
		await writeFile(
			new URL(`../public/${ogImagePath(id)}`, import.meta.url),
			await renderGuideOgImage(card),
		);
	}
}
