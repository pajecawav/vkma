// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { expect, it } from "vitest";

const dist = join(import.meta.dirname, "../dist");

function page(path: string) {
	const html = readFileSync(join(dist, path, "index.html"), "utf8");
	return new DOMParser().parseFromString(html.slice(html.indexOf("<body")), "text/html");
}

it.each(["ru", "en"])("renders gallery controls and standalone links in %s", async locale => {
	const prefix = locale === "ru" ? "" : "en/";
	const panel = ["timeline", "execute", "clients"].map(name => `${locale}/${name}.webp`);
	const presets = ["base", "vkui", "router", "game"];
	const labels =
		locale === "ru" ? ["Журнал", "Вызов", "Клиенты"] : ["Timeline", "Execute", "Clients"];
	for (const [path, files, choices] of [
		["devtools", panel, labels],
		["devtools/inspector", panel.map(file => file.replace("/", "/inspector-")), labels],
		["devtools/panel", panel, []],
		["devtools/extension", [`${locale}/extension.webp`], []],
		["create-app/presets", presets.map(name => `${name}.webp`), presets],
	] as const) {
		const doc = page(prefix + path);
		expect(doc.querySelectorAll("dialog.shot-viewer")).toHaveLength(1);
		expect(doc.querySelectorAll("figure.shots")).toHaveLength(
			choices.length ? 1 : files.length,
		);
		const buttons = [...doc.querySelectorAll(".shot-choices button")];
		expect(buttons.map(b => b.textContent)).toEqual(choices);
		const links = [...doc.querySelectorAll(".shot-strip a")];
		expect(links.map(a => a.getAttribute("href"))).toEqual(files.map(f => `/screenshots/${f}`));
		const ratios = new Set<number>();
		for (const link of links) {
			const img = link.querySelector("img")!;
			expect(img.alt.trim()).not.toBe("");
			const src = img.getAttribute("src")!;
			expect(src).toBe(link.getAttribute("href"));
			const webp = readFileSync(join(dist, src));
			// The generator emits metadata-free, lossless WebP (VP8L).
			expect(webp.toString("ascii", 8, 16)).toBe("WEBPVP8L");
			const { width, height } = await sharp(webp).metadata();
			expect(img.width).toBe(width);
			expect(img.height).toBe(height);
			ratios.add(width / height);
		}
		if (choices.length) {
			expect(ratios.size).toBe(1);
			expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
			expect(links[0].querySelector("img")?.loading).toBe("eager");
		}
	}
	expect(page(prefix + "bridge").querySelector("dialog.shot-viewer")).toBeNull();
});

it("uses every shipped screenshot in the documentation", () => {
	const full = ["", "en"]
		.map(dir => readFileSync(join(dist, dir, "llms-full.txt"), "utf8"))
		.join("\n");
	for (const file of readdirSync(join(dist, "screenshots"), {
		recursive: true,
		encoding: "utf8",
	})) {
		expect(file).not.toMatch(/\.png$/);
		if (file.endsWith(".webp")) {
			expect(full.includes(`/screenshots/${file.replaceAll("\\", "/")}`), file).toBe(true);
		}
	}
});
