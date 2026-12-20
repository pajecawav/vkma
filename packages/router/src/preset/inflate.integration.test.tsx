import {
	createMemoryHistory,
	createRouter,
	RouterProvider,
	redirect,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { currentHrefOf } from "../core/history-location.ts";
import { readPopoutState } from "../core/state-keys.ts";
import { useInflate } from "./app.tsx";
import { createApp } from "./builders.tsx";
import { useNavigator } from "./navigator.ts";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
	true;
let cleanup: (() => void) | undefined;
afterEach(async () => {
	await act(async () => cleanup?.());
});

async function setup(
	path: string,
	options: { mask?: string; warm?: boolean; inflate?: boolean } = {},
) {
	let nav!: ReturnType<typeof useNavigator>;
	const app = createApp({
		inflate: options.inflate ?? true,
		views: {
			a: {
				panels: {
					home: { component: () => null },
					item: {
						component: () => null,
						modals: { a: { component: () => null, modals: { b: () => null } } },
					},
				},
			},
		},
		modals: { settings: () => null },
		root: function Root({ app }) {
			nav = useNavigator();
			useInflate(app);
			return null;
		},
	});
	const initialPath = options.warm ? "/home" : (options.mask ?? path);
	const history = createMemoryHistory({ initialEntries: [initialPath] });
	const state = {
		custom: "retained",
		"vkma:modal": { props: { modalValue: 3 } },
		"vkma:popout": { id: "confirm", props: { itemId: 7 } },
	};
	if (!options.warm) {
		history.replace(initialPath, state);
	}
	const router = createRouter({ routeTree: app.routeTree, routeMasks: app.routeMasks, history });
	await router.load();
	if (options.warm || options.mask) {
		await router.navigate({
			href: path,
			replace: !options.warm,
			state: state as never,
			...(options.mask ? { mask: { to: options.mask } } : {}),
		});
	}
	if (options.mask) {
		expect(history.location.href).toBe(options.mask);
	}
	const root = createRoot(document.createElement("div"));
	cleanup = () => root.unmount();
	await act(async () => root.render(<RouterProvider router={router} />));
	return { router, nav };
}

describe("cold popout reconstruction", () => {
	it("does not overwrite a masked user navigation that supersedes a pending replay", async () => {
		let resolve!: () => void;
		const pending = new Promise<void>(done => {
			resolve = done;
		});
		const app = createApp({
			views: {
				a: {
					panels: {
						home: { component: () => null, loader: () => pending },
						item: { component: () => null },
						user: { component: () => null },
					},
				},
			},
			modals: { settings: () => null },
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			history: createMemoryHistory({ initialEntries: ["/item"] }),
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		await act(async () => {
			await router.navigate({ href: "/user?modal=settings#anchor", mask: { to: "/user" } });
			resolve();
			await pending;
		});
		expect(currentHrefOf(router)).toBe("/user?modal=settings#anchor");
		expect(router.history.location.href).toBe("/user");
	});

	it("stops a replay redirected to a different masked target", async () => {
		const app = createApp({
			views: {
				a: {
					panels: {
						home: {
							component: () => null,
							loader: () => {
								throw redirect({
									href: "/user?modal=settings#anchor",
									mask: { to: "/user" },
								});
							},
						},
						item: { component: () => null },
						user: { component: () => null },
					},
				},
			},
			modals: { settings: () => null },
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			history: createMemoryHistory({ initialEntries: ["/item"] }),
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		expect(currentHrefOf(router)).toBe("/user?modal=settings#anchor");
		expect(router.history.location.href).toBe("/user");
	});
	it.each([
		["home", "/home?tab=x#anchor", 1],
		["later panel", "/item?tab=x#anchor", 2],
		["nested modal", "/item/a/b?tab=x#anchor", 4],
	] as const)(
		"reconstructs the same underlying %s before the popout",
		async (_label, path, index) => {
			const { router, nav } = await setup(path);
			expect(router.history.location.state.__TSR_index).toBe(index);
			expect(readPopoutState(router.state.location.state)?.props).toEqual({ itemId: 7 });
			await act(async () => {
				nav.hidePopout();
			});
			expect(currentHrefOf(router)).toBe(path);
			expect(readPopoutState(router.state.location.state)).toBeUndefined();
			expect(router.state.location.state).toMatchObject({
				custom: "retained",
				"vkma:modal": { props: { modalValue: 3 } },
			});
			if (path.includes("/a/b")) {
				expect(router.history.location.pathname).toBe("/item");
				await act(async () => {
					nav.hideModal();
				});
				expect(currentHrefOf(router)).toBe("/item/a?tab=x#anchor");
				await act(async () => {
					nav.hideModal();
				});
				expect(currentHrefOf(router)).toBe("/item?tab=x#anchor");
			}
		},
	);

	it("restores a global modal's props and original mask under its popout", async () => {
		const path = "/item?modal=settings&tab=x#anchor";
		const mask = "/item?tab=x#anchor";
		const { router, nav } = await setup(path, { mask });
		expect(router.history.location.state.__TSR_index).toBe(3);
		expect(router.history.location.href).toBe(mask);
		await act(async () => {
			nav.hidePopout();
		});
		expect(currentHrefOf(router)).toBe(path);
		expect(router.history.location.href).toBe(mask);
		expect(router.state.location.state).toMatchObject({
			"vkma:modal": { props: { modalValue: 3 } },
		});
		expect(readPopoutState(router.state.location.state)).toBeUndefined();
		await act(async () => {
			nav.hideModal();
		});
		expect(currentHrefOf(router)).toBe(mask);
	});

	it("does not reconstruct warm history", async () => {
		const { router, nav } = await setup("/item?tab=x#anchor", { warm: true });
		expect(router.history.location.state.__TSR_index).toBe(1);
		await act(async () => {
			nav.hidePopout();
		});
		expect(currentHrefOf(router)).toBe("/home");
	});

	it("respects app.inflate=false even for a first-panel popout", async () => {
		const { router, nav } = await setup("/home?tab=x#anchor", { inflate: false });
		expect(router.history.location.state.__TSR_index).toBe(0);
		await act(async () => {
			nav.hidePopout();
		});
		expect(currentHrefOf(router)).toBe("/home?tab=x#anchor");
		expect(router.history.location.state.__TSR_index).toBe(0);
	});

	it("preserves a global modal's imperative mask on index-zero popout dismissal with inflate disabled", async () => {
		const { router, nav } = await setup("/home?modal=settings", {
			inflate: false,
			mask: "/home",
		});
		expect(router.history.location.state.__TSR_index).toBe(0);
		await act(async () => {
			nav.hidePopout();
		});
		expect(currentHrefOf(router)).toBe("/home?modal=settings");
		expect(router.history.location.href).toBe("/home");
		expect(readPopoutState(router.state.location.state)).toBeUndefined();
		expect(router.state.location.state).toMatchObject({
			"vkma:modal": { props: { modalValue: 3 } },
		});
	});
});
