import { describe, expect, it, vi } from "vitest";
import { createVkHistory } from "./vk-history.ts";

/** Native methods are synchronous; traversals and manual hashes deliver popstate later. */
function browser() {
	const events = new EventTarget();
	let entries: Array<{ href: string; state: any }> = [
		{ href: "https://app.test/#/", state: null },
	];
	let at = 0;
	const location = new URL(entries[0]!.href);
	const update = () => {
		location.href = entries[at]!.href;
	};
	const history = {
		get state() {
			return entries[at]!.state;
		},
		get length() {
			return entries.length;
		},
		pushState(state: any, _title: string, href = location.href) {
			entries = entries.slice(0, at + 1);
			entries.push({ href: new URL(href, location).href, state });
			at++;
			update();
		},
		replaceState(state: any, _title: string, href = location.href) {
			entries[at] = { href: new URL(href, location).href, state };
			update();
		},
		go(delta: number) {
			if (at + delta < 0 || at + delta >= entries.length) {
				return;
			}
			at += delta;
			update();
			queueMicrotask(() => events.dispatchEvent(new Event("popstate")));
		},
		back() {
			this.go(-1);
		},
		forward() {
			this.go(1);
		},
	};
	const nativePush = history.pushState.bind(history);
	return {
		win: {
			history,
			location,
			addEventListener: events.addEventListener.bind(events),
			removeEventListener: events.removeEventListener.bind(events),
		} as unknown as Window,
		hash: (href: string) => {
			nativePush(null, "", `#${href}`);
			queueMicrotask(() => events.dispatchEvent(new Event("popstate")));
		},
	};
}

describe("VK browser history integration", () => {
	it("stamps manual entries from the current optimistic index, including branches", async () => {
		const { win, hash } = browser();
		const { history } = createVkHistory({ window: win });
		history.push("/one");
		history.flush();
		history.push("/two");
		history.flush();
		hash("/three");
		await vi.waitFor(() => expect(history.location.pathname).toBe("/three"));
		expect(history.location.state.__TSR_index).toBe(3);
		history.back();
		await vi.waitFor(() => expect(history.location.pathname).toBe("/two"));
		history.back();
		await vi.waitFor(() => expect(history.location.pathname).toBe("/one"));
		history.replace("/replaced");
		history.flush();
		hash("/branch");
		await vi.waitFor(() => expect(history.location.pathname).toBe("/branch"));
		expect(history.location.state.__TSR_index).toBe(2);
		history.destroy();
	});

	it("does not reenter notification while stamping a blocked manual hash", async () => {
		const { win, hash } = browser();
		const { history } = createVkHistory({ window: win });
		history.push("/form");
		history.flush();
		const blocker = vi.fn((_args: unknown) => true);
		const unblock = history.block({ blockerFn: blocker });
		hash("/leave");
		await vi.waitFor(() => expect(blocker).toHaveBeenCalled());
		await vi.waitFor(() => expect(win.location.hash).toBe("#/form"));
		expect(blocker.mock.calls[0]?.[0]).toMatchObject({
			currentLocation: { pathname: "/form" },
			nextLocation: { pathname: "/leave" },
		});
		expect(history.location.pathname).toBe("/form");
		unblock();
		history.destroy();
	});
});
