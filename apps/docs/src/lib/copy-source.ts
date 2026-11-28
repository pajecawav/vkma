/** The code a copy button puts on the clipboard. In a tab group that is the
 *  shown panel's, never the whole group; in any other block the block's own.
 *  The button does not sit in one place: inside the code body in a plain
 *  block, in the header next to the file name or the tabs otherwise — so the
 *  lookup starts from the block, not from the button's parent. */
export function copySource(button: Element): HTMLElement | null {
	const block = button.closest(".code");
	if (!block) {
		return null;
	}
	const scope = block.querySelector('[role="tabpanel"]:not([hidden])') ?? block;
	return scope.querySelector<HTMLElement>("pre");
}
