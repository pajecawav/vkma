// The committed images must match their sources. `pnpm og` rewrites them.
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { OG_HEIGHT, OG_WIDTH, renderGuideOgImage, renderOgImage } from "../scripts/og.mjs";
import { guideCards, ogImagePath } from "../src/lib/og-cards.mjs";

const cards = [
	{ path: "og.png", render: renderOgImage },
	...Array.from(guideCards, ([id, card]) => ({
		path: ogImagePath(id),
		render: () => renderGuideOgImage(card),
	})),
];

it.each(cards)("$path matches its source and is 1200×630", async ({ path, render }) => {
	const rendered = Buffer.from(await render());
	const committed = await readFile(new URL(`../public/${path}`, import.meta.url));
	expect(committed.equals(rendered), `public/${path} is stale: run \`pnpm og\``).toBe(true);
	// PNG IHDR stores width and height at bytes 16 and 20.
	expect([committed.readUInt32BE(16), committed.readUInt32BE(20)]).toEqual([OG_WIDTH, OG_HEIGHT]);
});
