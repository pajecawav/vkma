// @vitest-environment happy-dom
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { expect, it, vi } from "vitest";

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

async function mountGallery() {
	const doc = page("create-app/presets");
	document.body.replaceChildren(doc.querySelector(".shots")!, doc.querySelector(".shot-viewer")!);
	const strip = document.querySelector<HTMLElement>(".shot-strip")!;
	vi.spyOn(strip, "clientWidth", "get").mockReturnValue(720);
	vi.resetModules();
	await vi.importActual("../src/scripts/screenshots");
	return strip;
}

it("selects the destination immediately and follows the strip again after interruption", async () => {
	const strip = await mountGallery();
	const buttons = document.querySelectorAll<HTMLButtonElement>(".shots button");
	const selected = () => document.querySelector('.shots [aria-pressed="true"]');
	// happy-dom rejects an unobserved finished promise when cancelling the indicator.
	const cancel = vi.spyOn(Animation.prototype, "cancel").mockImplementation(() => {});

	buttons[3].click();
	expect(selected()).toBe(buttons[3]);
	// A gesture can take over before the first frame, without a scroll event.
	strip.dispatchEvent(new Event("pointerdown"));
	expect(selected()).toBe(buttons[0]);
	expect(cancel).toHaveBeenCalledOnce();

	buttons[3].click();
	strip.scrollLeft = 720;
	strip.dispatchEvent(new Event("scroll"));
	expect(selected()).toBe(buttons[3]);
	strip.dispatchEvent(new Event("wheel"));
	expect(selected()).toBe(buttons[1]);
	expect(strip.style.scrollSnapType).toBe("");
	expect([...strip.querySelectorAll("a")].map(link => link.tabIndex)).toEqual([-1, 0, -1, -1]);
	cancel.mockRestore();
});

it("keeps a pending viewer image hidden until the opening animation can start", async () => {
	const strip = await mountGallery();
	strip.querySelector("a")!.click();
	const image = document.querySelector<HTMLImageElement>(".shot-canvas img")!;
	const animate = vi.spyOn(image, "animate");
	expect(image.hidden).toBe(true);
	image.dispatchEvent(new Event("load"));
	expect(image.hidden).toBe(false);
	expect(animate).toHaveBeenCalledOnce();
	document.querySelector<HTMLDialogElement>(".shot-viewer")!.close();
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
