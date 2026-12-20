import { describe, expect, it } from "vitest";
import {
	applyLocation,
	initialPanelsStack,
	panelsHistoryOf,
	previousPanelIndex,
} from "./panels-stack.ts";

describe("applyLocation", () => {
	it("does not swipe across unknown history slots after a reload and multi-step traversal", () => {
		let stack = applyLocation(initialPanelsStack(), 2, "a/item", "item");
		stack = applyLocation(stack, 0, "a/home", "home");
		stack = applyLocation(stack, 2, "a/item", "item");
		expect(panelsHistoryOf(stack)).toEqual(["a/item"]);
		expect(previousPanelIndex(stack)).toBeNull();
	});
	it("tracks overlays even without physical entry keys", () => {
		let stack = applyLocation(initialPanelsStack(), 0, "a/home");
		stack = applyLocation(stack, 1, "a/home", undefined, true);
		stack = applyLocation(stack, 2, "a/item");
		expect(previousPanelIndex(stack)).toBe(0);
	});
	it("does not restore an overlay on the previous panel when swiping", () => {
		let stack = applyLocation(initialPanelsStack(), 0, "a/home", "home");
		stack = applyLocation(stack, 1, "a/home", "modal", true);
		stack = applyLocation(stack, 2, "a/item", "item");
		expect(panelsHistoryOf(stack)).toEqual(["a/home", "a/item"]);
		expect(previousPanelIndex(stack)).toBe(0);
	});
	it("retains intervening panels on back/go-forward but truncates a new branch", () => {
		let stack = initialPanelsStack();
		for (const [index, panel] of ["a/home", "a/list", "a/item", "b/home"].entries()) {
			stack = applyLocation(stack, index, panel, `key${index}`);
		}
		stack = applyLocation(stack, 0, "a/home", "key0");
		stack = applyLocation(stack, 2, "a/item", "key2");
		expect(panelsHistoryOf(stack)).toEqual(["a/home", "a/list", "a/item"]);
		stack = applyLocation(stack, 0, "a/home", "key0");
		stack = applyLocation(stack, 1, "a/branch", "new");
		expect(stack.entries).toEqual(["a/home", "a/branch"]);
	});
	it("excludes repeated coordinates and limits history to the contiguous view", () => {
		let stack = initialPanelsStack();
		for (const [index, panel] of ["a/home", "a/item", "a/item", "a/item", "b/home"].entries()) {
			stack = applyLocation(stack, index, panel);
		}
		expect(panelsHistoryOf(stack)).toEqual(["b/home"]);
		stack = applyLocation(stack, 3, "a/item");
		expect(panelsHistoryOf(stack)).toEqual(["a/home", "a/item"]);
		stack = applyLocation(stack, 4, "a/branch");
		expect(panelsHistoryOf(stack)).toEqual(["a/home", "a/item", "a/branch"]);
	});
	it("anchors init at the real history index (survives reload)", () => {
		const next = applyLocation(initialPanelsStack(), 3, "item");
		expect(next).toEqual({
			entries: [null, null, null, "item"],
			cursor: 3,
		});
		expect(panelsHistoryOf(next)).toEqual(["item"]);
	});

	it("treats a stateless entry (manual hash edit) as a push", () => {
		let stack = applyLocation(initialPanelsStack(), 0, "home");
		stack = applyLocation(stack, 1, "list");
		stack = applyLocation(stack, null, "about"); // manual edit at index 2
		expect(stack.cursor).toBe(2);
		expect(panelsHistoryOf(stack)).toEqual(["home", "list", "about"]);
	});

	it("pushes and truncates the forward branch", () => {
		let stack = applyLocation(initialPanelsStack(), 0, "home");
		stack = applyLocation(stack, 1, "list");
		stack = applyLocation(stack, 2, "item");
		stack = applyLocation(stack, 1, "list"); // back
		stack = applyLocation(stack, 2, "feed"); // forward push over item
		expect(panelsHistoryOf(stack)).toEqual(["home", "list", "feed"]);
	});

	it("replaces on the same index", () => {
		let stack = applyLocation(initialPanelsStack(), 0, "home");
		stack = applyLocation(stack, 0, "about");
		expect(panelsHistoryOf(stack)).toEqual(["about"]);
	});

	it("pops into unknown earlier slots by filling them with the panel", () => {
		let stack = applyLocation(initialPanelsStack(), 5, "item");
		stack = applyLocation(stack, 4, "item"); // back into unknown slot 4
		expect(stack.entries[4]).toBe("item");
		expect(stack.cursor).toBe(4);
		// slot 5 is beyond the cursor (forward branch) and does not show
		expect(panelsHistoryOf(stack)).toEqual(["item"]);
	});
});
