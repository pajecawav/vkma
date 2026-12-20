import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppRootShell, useInflate } from "../preset/app.tsx";
import { createApp } from "../preset/builders.tsx";
import { useNavigator } from "../preset/navigator.ts";
import { useEnableSwipeBack } from "../react/hooks.ts";
import { VkView } from "./vk-view.tsx";

const byNav = vi.hoisted(
	() =>
		new Map<
			string,
			{
				history: string[];
				onSwipeBack: () => void;
				onSwipeBackStart: () => unknown;
			}
		>(),
);

const view = vi.hoisted(() => ({
	current: null as null | {
		history: string[];
		onSwipeBack: () => void;
		onSwipeBackStart: () => unknown;
	},
}));
vi.mock("@vkontakte/vkui", async importOriginal => ({
	...(await importOriginal<typeof import("@vkontakte/vkui")>()),
	View: (props: {
		nav: string;
		children: ReactNode;
		history: string[];
		onSwipeBack: () => void;
		onSwipeBackStart: () => unknown;
	}) => {
		view.current = props;
		byNav.set(props.nav, props);
		return <>{props.children}</>;
	},
	Panel: ({ children }: { children: ReactNode }) => <>{children}</>,
}));
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
	true;
let cleanup: (() => void) | undefined;
afterEach(async () => {
	await act(async () => cleanup?.());
});

describe("mounted View adapter", () => {
	it("observes foreign view boundaries in a persistent multi-View shell, including traversals and overlays", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			inflate: false,
			views: {
				a: {
					panels: {
						home: { component: () => null },
						item: { component: () => null, modals: { detail: () => null } },
						other: { component: () => null },
					},
				},
				b: { panels: { b: { component: () => null } } },
			},
			root: function Root({ app }) {
				nav = useNavigator();
				return (
					<>
						{Object.values(app.views).map(route => (
							<VkView key={route.id} view={route} />
						))}
					</>
				);
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history: createMemoryHistory({ initialEntries: ["/home"] }),
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		for (const to of ["/item", "/b", "/other"]) {
			await act(async () => {
				await router.navigate({ to });
			});
		}
		expect(byNav.get("a")?.history).toEqual(["a/other"]);
		expect(byNav.get("a")?.onSwipeBackStart()).toBe("prevent");
		await act(async () => {
			router.history.go(-2);
		});
		expect(byNav.get("a")?.history).toEqual(["a/home", "a/item"]);
		await act(async () => {
			router.history.go(2);
		});
		expect(byNav.get("a")?.history).toEqual(["a/other"]);
		await act(async () => {
			router.history.go(-2);
		});
		await act(async () => {
			await nav.showModal({ to: "/item/detail" });
		});
		await act(async () => {
			nav.showPopout("unknown");
		});
		expect(byNav.get("a")?.history).toEqual(["a/home", "a/item"]);
		await act(async () => {
			byNav.get("a")?.onSwipeBack();
		});
		expect(router.state.location.pathname).toBe("/home");
		expect(router.history.location.state.__TSR_index).toBe(0);
		await act(async () => {
			for (const to of ["/item", "/b", "/other"]) {
				await router.navigate({ to });
			}
		});
		expect(byNav.get("a")?.history).toEqual(["a/other"]);
	});
	it("keeps physical masked overlay indexes, a contiguous view history and correct swipe movement", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			inflate: false,
			views: {
				a: {
					panels: {
						home: { component: () => null },
						"item/$id": { component: () => null, modals: { detail: () => null } },
					},
				},
				b: { panels: { b: { component: () => null } } },
			},
			root: function Root({ app }) {
				nav = useNavigator();
				return <AppRootShell app={app} />;
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history: createMemoryHistory({ initialEntries: ["/home"] }),
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		await act(async () => {
			await nav.push({ to: "/item/1" });
		});
		await act(async () => {
			await nav.showModal({ to: "/item/1/detail" });
		});
		expect(router.state.location.state.__TSR_index).not.toBe(
			router.history.location.state.__TSR_index,
		);
		await act(async () => {
			nav.showPopout("unknown");
		});
		expect(router.history.location.state.__TSR_index).toBe(3);
		expect(view.current?.history).toEqual(["a/home", "a/item/$id"]);
		await act(async () => {
			view.current?.onSwipeBack();
		});
		expect(router.state.location.pathname).toBe("/home");
		expect(router.history.location.state.__TSR_index).toBe(0);
		await act(async () => {
			router.history.forward();
		});
		expect(view.current?.history).toEqual(["a/home", "a/item/$id"]);
		await act(async () => {
			await nav.push({ to: "/b" });
		});
		expect(view.current?.history).toEqual(["b/b"]);
		await act(async () => {
			nav.back();
		});
		expect(view.current?.history).toEqual(["a/home", "a/item/$id"]);
		await act(async () => {
			await nav.push({ to: "/item/2" });
		});
		expect(view.current?.history).toEqual(["a/home", "a/item/$id"]);
	});

	it("gates panel swipes without any native manager, and releases inactive panel requests", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		function Drawing() {
			useEnableSwipeBack(false, "/view:a/draw");
			return null;
		}
		function Other() {
			useEnableSwipeBack(true, "/view:a/other");
			return null;
		}
		const app = createApp({
			inflate: false,
			views: {
				a: {
					panels: {
						home: { component: () => null },
						draw: { component: Drawing },
						other: { component: Other },
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				return <AppRootShell app={app} />;
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			history: createMemoryHistory({ initialEntries: ["/home"] }),
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		expect(view.current?.onSwipeBackStart()).toBe("prevent"); // no previous VKUI panel
		await act(async () => {
			await nav.push({ to: "/draw" });
		});
		expect(view.current?.onSwipeBackStart()).toBe("prevent");
		await act(async () => {
			await nav.push({ to: "/other" });
		});
		expect(view.current?.onSwipeBackStart()).toBeUndefined();
	});

	it("does not inflate a masked warm remount whose logical index is stale", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		let inflate = false;
		const app = createApp({
			views: {
				a: {
					panels: {
						home: { component: () => null },
						item: { component: () => null, modals: { a: () => null } },
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				useInflate(app, inflate);
				return null;
			},
		});
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history: createMemoryHistory({ initialEntries: ["/home"] }),
		});
		await router.load();
		let root = createRoot(document.createElement("div"));
		cleanup = () => root.unmount();
		await act(async () => root.render(<RouterProvider router={router} />));
		await act(async () => {
			await nav.push({ to: "/item" });
			await nav.showModal({ to: "/item/a", state: true });
		});
		const index = router.history.location.state.__TSR_index;
		await act(async () => root.unmount());
		inflate = true;
		root = createRoot(document.createElement("div"));
		await act(async () => root.render(<RouterProvider router={router} />));
		expect(router.history.location.state.__TSR_index).toBe(index);
		expect(router.state.location.pathname).toBe("/item/a");
		await act(async () => {
			nav.backToFirst();
		});
		expect(router.state.location.pathname).toBe("/home");
	});
});
