import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { ConfigProvider, Epic } from "@vkontakte/vkui";
import { act, useEffect, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, expectTypeOf, it } from "vitest";
import { usePanelLoaderData, usePanelParams, usePanelSearch } from "../react/hooks.ts";
import { Modals } from "../vkui/modals.tsx";
import { NotFound } from "../vkui/not-found.tsx";
import { storyKeyOf, VkView } from "../vkui/vk-view.tsx";
import { owningViewIdOf, useActiveStory, useInflate } from "./app.tsx";
import { createApp, type AppHandle } from "./builders.tsx";
import { definePanel, panelRouteId } from "./define-panel.ts";
import { defineView } from "./define-view.ts";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
	true;
let cleanup: (() => void) | undefined;
afterEach(async () => {
	await act(async () => cleanup?.());
});

function EpicShell({ app }: { app: AppHandle }): ReactElement {
	useInflate(app);
	const active = useActiveStory(app);
	return active === null ? (
		<NotFound />
	) : (
		<>
			<Epic activeStory={active}>
				{Object.values(app.views).map(view => (
					<VkView key={view.id} nav={storyKeyOf(view.id)} view={view} />
				))}
			</Epic>
			<Modals entries={app.modals} exitDuration={1} />
		</>
	);
}

async function setup(shell: "default" | "epic", withModals: boolean, path = "/", inflate = false) {
	let modalRouteId = "";
	let modalRead: { params: unknown; search: unknown; data: unknown } | undefined;
	function Home(): ReactElement {
		const data = usePanelLoaderData(home);
		const search = usePanelSearch(home);
		return (
			<p>
				home screen:{data?.title}:{search?.tab}
			</p>
		);
	}
	function IndexModal(): ReactElement {
		const params = usePanelParams(modalRouteId);
		const search = usePanelSearch(home);
		const data = usePanelLoaderData(home);
		useEffect(() => {
			modalRead = { params, search, data };
		}, [params, search, data]);
		return <p>index modal</p>;
	}
	const home = definePanel("a", "index", {
		component: Home,
		beforeLoad: () => ({ panelContext: "kept" }),
		loader: () => ({ title: "index data" }),
		validateSearch: (search: Record<string, unknown>): { tab?: string } => ({
			tab: typeof search["tab"] === "string" ? search["tab"] : undefined,
		}),
		...(withModals ? { modals: { "a/$id": IndexModal } } : {}),
	});
	const app = createApp({
		inflate,
		views: {
			a: {
				panels: {
					index: home,
					item: {
						component: () => <p>item screen</p>,
						modals: {
							attendees: { component: () => null, modals: { invite: () => null } },
						},
					},
				},
			},
			b: { panels: { other: { component: () => <p>other screen</p> } } },
		},
		...(shell === "epic" ? { root: EpicShell } : {}),
	});
	const router = createRouter({
		routeTree: app.routeTree,
		routeMasks: app.routeMasks,
		history: createMemoryHistory({ initialEntries: [path] }),
		defaultNotFoundComponent: () => <p>fixture 404</p>,
	});
	modalRouteId = app.modals.find(entry => entry.routeId.endsWith("/a/$id"))?.routeId ?? "";
	await router.load();
	const container = document.createElement("div");
	document.body.append(container);
	const root = createRoot(container);
	cleanup = () => {
		root.unmount();
		container.remove();
	};
	await act(async () =>
		root.render(
			<ConfigProvider transitionMotionEnabled={false}>
				<RouterProvider router={router} />
			</ConfigProvider>,
		),
	);
	const resolved = () => {
		expect(
			router.state.matches.some(
				match =>
					match.status === "notFound" || (match as { _notFound?: boolean })._notFound,
			),
		).toBe(false);
		expect(owningViewIdOf(router.state.matches, Object.values(app.views))).not.toBeNull();
	};
	return { app, router, home, container, resolved, modalRead: () => modalRead };
}

describe.each(["default", "epic"] as const)("multi-view index matching (%s shell)", shell => {
	it("matches a lazy index from a definition hub alongside another view", async () => {
		const a = defineView("a");
		const b = defineView("b");
		let lazyRouteId = "";
		function LazyHome(): ReactElement {
			const data = usePanelLoaderData(home);
			return <p>lazy home:{data?.value}</p>;
		}
		const home = a.panel("index", { loader: () => ({ value: "loaded" }) }, async routeId => {
			lazyRouteId = routeId;
			return { component: LazyHome };
		});
		b.panel("other", { component: () => <p>other</p> });
		const app = createApp({
			inflate: false,
			views: [a, b],
			...(shell === "epic" ? { root: EpicShell } : {}),
		});
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history: createMemoryHistory({ initialEntries: ["/"] }),
		});
		await router.load();
		const container = document.createElement("div");
		document.body.append(container);
		const root = createRoot(container);
		cleanup = () => {
			root.unmount();
			container.remove();
		};
		await act(async () =>
			root.render(
				<ConfigProvider transitionMotionEnabled={false}>
					<RouterProvider router={router} />
				</ConfigProvider>,
			),
		);
		expect(
			router.state.matches.some(
				match =>
					match.status === "notFound" || (match as { _notFound?: boolean })._notFound,
			),
		).toBe(false);
		expect(router.state.matches.map(match => match.routeId)).toContain(home.routeId);
		expect(lazyRouteId).toBe("/view:a/index");
		expect(container.textContent).toContain("lazy home:loaded");
	});

	it.each([false, true])(
		"matches /, sibling panels and local modals (index modals=%s)",
		async withModals => {
			const { app, router, home, container, resolved, modalRead } = await setup(
				shell,
				withModals,
				"/?tab=initial",
			);
			resolved();
			expect(container.textContent).toContain("home screen:index data:initial");
			expect(home.routeId).toBe(app.panels["a/index"].routeId);
			expect(home.routeId).toBe("/view:a/index");
			expect(panelRouteId("a", "index")).toBe(home.routeId);
			expect(router.routesById[`${home.routeId}/`]?.path).toBe("/");
			expectTypeOf(home.routeId).toEqualTypeOf<"/view:a/index">();
			for (const to of ["/item", "/", "/other", "/"]) {
				await act(async () => {
					await router.navigate({ to });
				});
				resolved();
			}
			expect(container.textContent).toContain("home screen");
			if (withModals) {
				await act(async () => {
					await router.navigate({
						to: "/a/$id",
						params: { id: "7" },
						search: { tab: "modal" },
					});
				});
				resolved();
				expect(router.history.location.pathname).toBe("/");
				const indexMatch = router.state.matches.find(
					match => match.routeId === home.routeId,
				);
				expect(indexMatch?.loaderData).toEqual({ title: "index data" });
				expect(indexMatch?.search).toMatchObject({ tab: "modal" });
				expect(router.state.matches.at(-1)?.context).toMatchObject({
					panelContext: "kept",
				});
				expect(modalRead()).toMatchObject({
					params: { id: "7" },
					data: { title: "index data" },
					search: { tab: "modal" },
				});
				await act(async () => {
					router.history.back();
				});
				resolved();
				expect(router.state.location.pathname).toBe("/");
				expect(container.textContent).toContain("home screen");
			}
			for (const to of withModals
				? ["/definitely-unknown", "/a/7/unknown-child"]
				: ["/definitely-unknown"]) {
				await act(async () => {
					await router.navigate({ to });
				});
				expect(owningViewIdOf(router.state.matches, Object.values(app.views))).toBeNull();
				expect(
					router.state.matches.some(
						match =>
							match.status === "notFound" ||
							(match as { _notFound?: boolean })._notFound,
					),
				).toBe(true);
				expect(container.textContent).not.toContain("home screen");
			}
		},
	);

	it("returns from a cold index-modal deep link to the real index leaf", async () => {
		const { router, container, resolved, home } = await setup(shell, true, "/a/7", true);
		resolved();
		expect(router.history.location.state.__TSR_index).toBe(1);
		expect(router.state.matches.map(match => match.routeId)).toContain(home.routeId);
		await act(async () => {
			router.history.back();
		});
		expect(router.state.location.pathname).toBe("/");
		resolved();
		expect(container.textContent).toContain("home screen:index data");
	});

	it("returns to the index panel after a cold nested-modal replay", async () => {
		const { router, container, resolved } = await setup(
			shell,
			false,
			"/item/attendees/invite",
			true,
		);
		resolved();
		expect(router.history.location.state.__TSR_index).toBe(3);
		for (const pathname of ["/item/attendees", "/item", "/"]) {
			await act(async () => {
				router.history.back();
			});
			expect(router.state.location.pathname).toBe(pathname);
			resolved();
		}
		expect(container.textContent).toContain("home screen:index data");
		expect(container.textContent).not.toContain("fixture 404");
	});
});
