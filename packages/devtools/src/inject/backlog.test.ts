import { expect, test } from "vitest";
import { Backlog } from "./backlog.ts";

test("the backlog keeps the newest events within the row and byte budgets", () => {
	const backlog = new Backlog<{ name: string; payload?: unknown }>();
	for (let i = 0; i <= 500; i++) {
		backlog.push({ name: String(i) });
	}
	expect(backlog.drain().map(event => event.name)).toEqual(
		Array.from({ length: 500 }, (_, i) => String(i + 1)),
	);
	backlog.push({ name: "old", payload: new Uint8Array(5 * 1024 * 1024) });
	backlog.push({ name: "new", payload: new Uint8Array(5 * 1024 * 1024) });
	expect(backlog.drain().map(event => event.name)).toEqual(["new"]);
	expect(backlog.drain()).toEqual([]);
});

test("measuring a captured event does not call application getters or toJSON", () => {
	const backlog = new Backlog<{ name: string; payload?: unknown }>();
	const payload = {
		get ref() {
			throw new Error("getter must not be evaluated");
		},
		toJSON() {
			throw new Error("toJSON must not be called");
		},
	};
	backlog.push({ name: "captured", payload });
	expect(backlog.drain()[0]?.payload).toBe(payload);
});
