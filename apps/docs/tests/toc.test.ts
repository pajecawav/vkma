// @vitest-environment happy-dom
import { expect, it, vi } from "vitest";

it("tracks the last section at the bottom and respects anchors sharing that scroll position", async () => {
	document.body.innerHTML = `
		<aside class="toc"><a href="#start">Start</a><a href="#packages">Packages</a><a href="#install">Install</a></aside>
		<article class="prose"><h2 id="start"></h2><h2 id="packages"></h2><h2 id="install"></h2></article>`;
	const root = document.documentElement;
	vi.spyOn(root, "scrollHeight", "get").mockReturnValue(2400);
	const height = vi.spyOn(root, "clientHeight", "get").mockReturnValue(1200);
	const positions = [200, 1310, 1900];
	for (const [index, heading] of document.querySelectorAll("h2").entries()) {
		vi.spyOn(heading, "getBoundingClientRect").mockImplementation(
			() => new DOMRect(0, positions[index] - root.scrollTop, 720, 28),
		);
	}
	const current = () =>
		[...document.querySelectorAll(".toc [aria-current=true]")].map(link =>
			link.getAttribute("href"),
		);
	const scroll = async (top: number) => {
		root.scrollTop = top;
		window.dispatchEvent(new Event("scroll"));
		await new Promise(requestAnimationFrame);
	};

	await import("../src/scripts/site");
	expect(current()).toEqual(["#start"]);
	// At this height Packages reaches the old 120px line only in the final
	// 10px of scroll. A normal wheel step used to skip it in both directions.
	await scroll(1080);
	expect(current()).toEqual(["#packages"]);
	await scroll(1199.75);
	expect(current()).toEqual(["#install"]);
	await scroll(1080);
	expect(current()).toEqual(["#packages"]);
	await scroll(1200);

	// A jump to Packages also lands at the bottom, without another scroll.
	await new Promise<Event>(resolve => {
		window.addEventListener("hashchange", resolve, { once: true });
		location.hash = "packages";
	});
	await new Promise(requestAnimationFrame);
	expect(current()).toEqual(["#packages"]);
	await scroll(500);
	expect(current()).toEqual(["#start"]);
	await scroll(1200);
	expect(current()).toEqual(["#install"]);

	// After a jump just above the bottom, even a short scroll should release
	// the anchor while its heading is still on screen.
	await scroll(1190);
	window.dispatchEvent(new Event("pageshow"));
	await new Promise(requestAnimationFrame);
	expect(current()).toEqual(["#packages"]);
	await scroll(1200);
	expect(current()).toEqual(["#install"]);

	// Even when neither of the last two headings can reach the reading line.
	height.mockReturnValue(1800);
	await scroll(0);
	expect(current()).toEqual(["#start"]);
	await scroll(480);
	expect(current()).toEqual(["#packages"]);
	await scroll(600);
	expect(current()).toEqual(["#install"]);

	// When everything fits, opening the page should still mark the first item.
	height.mockReturnValue(2400);
	await scroll(0);
	expect(current()).toEqual(["#start"]);
});
