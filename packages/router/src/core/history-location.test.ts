import { describe, expect, it } from "vitest";
import { canonicalHrefOf, currentHrefOf } from "./history-location.ts";

describe("canonical masked location snapshots", () => {
	it("reads the event's own stored href, never an unrelated current history entry", () => {
		const eventLocation = {
			href: "/item?modal=fooanchor",
			maskedLocation: { state: { __tempLocation: { href: "/item?modal=foo#anchor" } } },
		};
		const router = {
			state: { location: { href: "/user" } },
			get history(): never {
				throw new Error("physical entry must not be read");
			},
		};
		expect(canonicalHrefOf(eventLocation)).toBe("/item?modal=foo#anchor");
		expect(currentHrefOf(router)).toBe("/user");
		router.state.location.href = "/newer-user";
		expect(canonicalHrefOf(eventLocation)).toBe("/item?modal=foo#anchor");
	});

	it("ignores an unadopted temporary location", () => {
		const location = { href: "/panel", state: { __tempLocation: { href: "/stale-modal" } } };
		expect(canonicalHrefOf(location)).toBe("/panel");
	});
});
