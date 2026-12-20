import {
	createMemoryHistory,
	createRouter,
	RouterProvider,
	notFound,
} from "@tanstack/react-router";
import { Alert } from "@vkontakte/vkui";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useModalProps, usePanelParams } from "../react/hooks.ts";
import { Modals } from "../vkui/modals.tsx";
import { ModalPageSurface } from "../vkui/modals.tsx";
import { Popouts } from "../vkui/popouts.tsx";
import { useInflate } from "./app.tsx";
import { createApp, type AppHandle } from "./builders.tsx";
import { createVkLink } from "./link.tsx";
import { useNavigator } from "./navigator.ts";

(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT =
	true;
let dispose: (() => void) | undefined;
afterEach(async () => {
	await act(async () => dispose?.());
	vi.restoreAllMocks();
});
async function mount(app: AppHandle, path = "/feed", defaultNotFoundComponent?: () => ReactNode) {
	const router = createRouter({
		routeTree: app.routeTree,
		routeMasks: app.routeMasks,
		history: createMemoryHistory({ initialEntries: [path] }),
		defaultNotFoundComponent,
	});
	await router.load();
	const container = document.createElement("div");
	document.body.append(container);
	const root = createRoot(container);
	dispose = () => {
		root.unmount();
		container.remove();
	};
	await act(async () => {
		root.render(<RouterProvider router={router} />);
	});
	return { router, container };
}
const panel = { component: () => null };

describe("mounted preset integration", () => {
	function encodedModalApp() {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: panel,
						"item/$id": {
							...panel,
							modals: {
								info: {
									component: function Info() {
										const props = useModalProps<{ title: string }>();
										return <span>{props?.title}</span>;
									},
									modals: { child: () => null },
								},
							},
						},
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				useInflate(app);
				return <Modals entries={app.modals} exitDuration={1} />;
			},
		});
		return { app, getNav: () => nav };
	}
	it.each(["Моя встреча", "a/b?c#d"])(
		"restores nested links with path parameter %s",
		async id => {
			const { app } = encodedModalApp();
			const path = `/item/${encodeURIComponent(id)}`;
			const { router } = await mount(app, `${path}/info/child`);
			expect(router.history.location.state.__TSR_index).toBe(3);
			expect(router.history.location.state.__tempLocation?.href).toBe(`${path}/info/child`);
		},
	);
	it("preserves modal props and the parent entry for encoded path params", async () => {
		const { app, getNav } = encodedModalApp();
		const { router, container } = await mount(app);
		const params = { id: "Моя встреча" };
		await act(async () => {
			await getNav().showModal({ to: "/item/$id/info", params, props: { title: "parent" } });
		});
		expect(container.textContent).toContain("parent");
		await act(async () => {
			await getNav().showModal({ to: "/item/$id/info/child", params });
		});
		expect(router.history.location.state.__TSR_index).toBe(2);
		await act(async () => getNav().back());
		expect(router.history.location.state.__tempLocation?.href).toBe(
			`/item/${encodeURIComponent(params.id)}/info`,
		);
	});
	it("stops replay when the user changes state at the pending ancestor URL", async () => {
		let resolve!: () => void;
		const waiting = new Promise<void>(done => {
			resolve = done;
		});
		const app = createApp({
			views: {
				feed: { panels: { feed: { ...panel, loader: () => waiting }, target: panel } },
			},
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const { router } = await mount(app, "/target");
		expect(router.history.location.pathname).toBe("/feed");
		await act(async () => {
			const change = router.navigate({
				href: "/feed",
				state: { "vkma:popout": { id: "confirm" } } as never,
			});
			resolve();
			await change;
		});
		expect(router.history.location.pathname).toBe("/feed");
		expect(router.state.location.state).toMatchObject({ "vkma:popout": { id: "confirm" } });
	});
	it("rethrows render-time notFound past the panel's ordinary error boundary", async () => {
		const ordinaryError = vi.fn(() => <span>ordinary error</span>);
		const onCatch = vi.fn();
		const app = createApp({
			inflate: false,
			views: {
				a: {
					panels: {
						home: {
							component: () => {
								throw notFound();
							},
							errorComponent: ordinaryError,
							onCatch,
						},
					},
				},
			},
		});
		const { container } = await mount(app, "/home", () => <span>not found</span>);
		expect(container.textContent).toContain("not found");
		expect(container.textContent).not.toContain("ordinary error");
		expect(ordinaryError).not.toHaveBeenCalled();
		expect(onCatch).not.toHaveBeenCalled();
	});
	it.each(["beforeLoad", "loader"] as const)(
		"does not let a panel boundary catch its view's %s failure",
		async kind => {
			const fail = () => {
				throw new Error("view failed");
			};
			const app = createApp({
				inflate: false,
				views: {
					a: {
						[kind]: fail,
						errorComponent: () => <span>view fallback</span>,
						panels: {
							home: {
								component: () => <span>normal</span>,
								errorComponent: () => <span>panel fallback</span>,
							},
						},
					},
				},
			});
			const { container } = await mount(app, "/home");
			expect(container.textContent).toContain("view fallback");
			expect(container.textContent).not.toContain("panel fallback");
			expect(container.textContent).not.toContain("normal");
		},
	);

	it("inherits the root error boundary when a failed view has no boundary", async () => {
		const app = createApp({
			inflate: false,
			views: {
				a: {
					beforeLoad: () => {
						throw new Error("view failed");
					},
					panels: {
						home: {
							component: () => <span>normal</span>,
							errorComponent: () => <span>panel fallback</span>,
						},
					},
				},
			},
		});
		app.routeTree.update({ errorComponent: () => <span>root fallback</span> });
		const { container } = await mount(app, "/home");
		expect(container.textContent).toContain("root fallback");
		expect(container.textContent).not.toContain("panel fallback");
	});

	it("lets TanStack render the root boundary for a root beforeLoad error", async () => {
		const app = createApp({
			inflate: false,
			views: {
				a: {
					errorComponent: () => <span>view fallback</span>,
					panels: { home: { component: () => <span>normal</span> } },
				},
			},
		});
		app.routeTree.options.beforeLoad = () => {
			throw new Error("root failed");
		};
		app.routeTree.update({ errorComponent: () => <span>root fallback</span> });
		const { container } = await mount(app, "/home");
		expect(container.textContent).toContain("root fallback");
		expect(container.textContent).not.toContain("view fallback");
		expect(container.textContent).not.toContain("normal");
	});
	it("masks nested index-panel modals without changing handle ids or hook params", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		let params: unknown;
		const app = createApp({
			inflate: false,
			views: {
				feed: {
					panels: {
						index: {
							...panel,
							modals: {
								"a/$id": {
									component: () => null,
									modals: { "b/$child": () => null },
								},
							},
						},
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				params = usePanelParams(app.modals.at(-1)!.routeId);
				return null;
			},
		});
		const { router } = await mount(app, "/");
		await act(async () => {
			await nav.showModal({ to: "/a/$id/b/$child", params: { id: "7", child: "8" } });
		});
		expect(router.state.location.pathname).toBe("/a/7/b/8");
		expect(router.history.location.pathname).toBe("/");
		expect(params).toMatchObject({ id: "7", child: "8" });
		expect(router.state.matches.map(match => match.routeId)).toContain(
			app.panels["feed/index"].routeId,
		);
	});

	it("uses router-aware first-entry dismissal from the actual modal host", async () => {
		const app = createApp({
			inflate: false,
			views: {
				feed: {
					panels: {
						"feed/$id": {
							...panel,
							modals: {
								a: () => (
									<ModalPageSurface disableOpenAnimation disableCloseAnimation>
										<span data-testid="sheet">sheet</span>
									</ModalPageSurface>
								),
							},
						},
					},
				},
			},
		});
		const { router } = await mount(app, "/feed/7/a?tab=x");
		await act(async () => {
			document
				.querySelector('[data-testid="sheet"]')!
				.dispatchEvent(
					new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
				);
		});
		expect(router.state.location.href).toBe("/feed/7?tab=x");
		expect(router.history.location.state.__TSR_index).toBe(0);
	});
	it("closes only the Alert on Escape above an actual ModalPage", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			inflate: false,
			views: {
				feed: {
					panels: {
						feed: {
							...panel,
							modals: {
								a: () => (
									<ModalPageSurface disableOpenAnimation disableCloseAnimation>
										<span data-testid="sheet">sheet</span>
									</ModalPageSurface>
								),
							},
						},
					},
				},
			},
			popouts: {
				alert: ({ onClose }: { onClose: () => void }) => (
					<Alert
						autoFocus={false}
						onClose={onClose}
						onClosed={() => {}}
						actions={[]}
						title="alert"
					/>
				),
			},
			root: function Root({ app }) {
				nav = useNavigator();
				return (
					<>
						<Modals entries={app.modals} />
						<Popouts entries={app.popouts} />
					</>
				);
			},
		});
		const { router } = await mount(app);
		await act(async () => {
			await nav.showModal({ to: "/feed/a" });
		});
		await act(async () => {
			nav.showPopout("alert");
		});
		const back = vi.spyOn(router.history, "back");
		const nativeBack = vi.spyOn(window.history, "back").mockImplementation(() => {});
		await act(async () => {
			nav.hideModal();
		});
		expect(back).not.toHaveBeenCalled();
		await act(async () => {
			document
				.querySelector('[data-testid="sheet"]')!
				.dispatchEvent(
					new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
				);
		});
		expect(back).toHaveBeenCalledTimes(1);
		expect(nativeBack).not.toHaveBeenCalled();
		expect(router.state.location.pathname).toBe("/feed/a");
		expect(router.state.location.state).not.toHaveProperty("vkma:popout");
		await act(async () => {
			document
				.querySelector('[data-testid="sheet"]')!
				.dispatchEvent(
					new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }),
				);
		});
		expect(back).toHaveBeenCalledTimes(2);
		expect(router.state.location.pathname).toBe("/feed");
	});

	it.each(["beforeLoad", "lazy", "render"] as const)(
		"uses the panel error fallback for %s errors",
		async kind => {
			const fail = () => {
				throw new Error(kind);
			};
			const app = createApp({
				inflate: false,
				views: {
					feed: {
						errorComponent: () => <span>view fallback</span>,
						panels: {
							feed: {
								component: kind === "render" ? fail : () => <span>normal</span>,
								...(kind === "beforeLoad" ? { beforeLoad: fail } : {}),
								...(kind === "lazy" ? { lazy: async () => fail() } : {}),
								errorComponent: () => <span>panel fallback</span>,
							},
						},
					},
				},
			});
			const { container } = await mount(app);
			expect(container.textContent).toContain("panel fallback");
			expect(container.textContent).not.toContain("normal");
			expect(container.textContent).not.toContain("view fallback");
		},
	);
	it("matches index-panel modals through a deterministic panel wrapper", async () => {
		const app = createApp({
			views: {
				feed: {
					panels: {
						index: {
							...panel,
							modals: { a: { component: () => null, modals: { b: () => null } } },
						},
					},
				},
			},
			root: () => null,
		});
		const { router } = await mount(app, "/a/b");
		expect(
			router.state.matches.every(
				match =>
					match.status === "success" && !(match as { _notFound?: boolean })._notFound,
			),
		).toBe(true);
		expect(router.state.matches.map(match => match.routeId)).toContain(
			app.panels["feed/index"].routeId,
		);
		expect(app.panels["feed/index"].routeId).toBe("/view:feed/index");
		expect(router.state.matches.at(-1)?.pathname).toBe("/a/b");
		await act(async () => {
			await router.navigate({ to: "/" });
		});
		expect(
			router.state.matches.every(
				match =>
					match.status === "success" && !(match as { _notFound?: boolean })._notFound,
			),
		).toBe(true);
	});

	it("renders loader errors instead of normal content and recovers after invalidation", async () => {
		let failing = true;
		const fallback = ({ error }: { error: unknown }) => (
			<span>fallback:{(error as Error).message}</span>
		);
		const app = createApp({
			inflate: false,
			views: {
				feed: {
					errorComponent: fallback,
					panels: {
						feed: {
							component: () => <span>normal</span>,
							loader: () => {
								if (failing) {
									throw new Error("load");
								}
								return 1;
							},
						},
					},
				},
			},
		});
		const { router, container } = await mount(app);
		expect(container.textContent).toContain("fallback:load");
		expect(container.textContent).not.toContain("normal");
		failing = false;
		await act(async () => {
			await router.invalidate();
		});
		expect(container.textContent).toContain("normal");
		expect(container.textContent).not.toContain("fallback");
	});

	it("respects app.inflate=false, with an explicit hook override", async () => {
		const app = createApp({
			inflate: false,
			views: { feed: { panels: { feed: panel, other: panel } } },
		});
		const { router } = await mount(app, "/other");
		expect(router.history.location.state.__TSR_index).toBe(0);
	});

	it("allows an explicit inflate override over the app default", async () => {
		const app = createApp({
			inflate: false,
			views: { feed: { panels: { feed: panel, other: panel } } },
			root: function Root({ app }) {
				useInflate(app, true);
				return null;
			},
		});
		const { router } = await mount(app, "/other");
		expect(router.history.location.state.__TSR_index).toBe(1);
	});

	it("retains a cold popout's serializable props through panel replay", async () => {
		const app = createApp({
			views: { feed: { panels: { feed: panel, other: panel } } },
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const history = createMemoryHistory({ initialEntries: ["/other"] });
		history.replace("/other", {
			custom: 1,
			"vkma:popout": { id: "confirm", props: { itemId: 7 } },
		});
		const router = createRouter({ routeTree: app.routeTree, history });
		await router.load();
		const root = createRoot(document.createElement("div"));
		dispose = () => root.unmount();
		await act(async () => {
			root.render(<RouterProvider router={router} />);
		});
		expect(router.state.location.state).toMatchObject({
			custom: 1,
			"vkma:popout": { id: "confirm", props: { itemId: 7 } },
		});
	});

	it("restores a global modal mask and transient props after cold replay", async () => {
		const app = createApp({
			views: { feed: { panels: { feed: panel, other: panel } } },
			modals: { a: () => null },
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const history = createMemoryHistory({ initialEntries: ["/other"] });
		history.replace("/other", { custom: 1, "vkma:modal": { props: { x: 2 } } });
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history,
		});
		await router.load();
		await router.navigate({
			href: "/other?modal=a&tab=x#anchor",
			mask: { to: "/other?tab=x#anchor" },
			state: true,
			replace: true,
		});
		const root = createRoot(document.createElement("div"));
		dispose = () => root.unmount();
		await act(async () => {
			root.render(<RouterProvider router={router} />);
		});
		expect(router.history.location.state.__TSR_index).toBe(2);
		expect(router.state.location.search.modal).toBe("a");
		expect(router.history.location.href).toBe("/other?tab=x#anchor");
		expect(router.state.location.state).toMatchObject({
			custom: 1,
			"vkma:modal": { props: { x: 2 } },
		});
		await act(async () => {
			router.history.back();
		});
		expect(router.state.location.href).toBe("/other?tab=x#anchor");
	});

	it("stops an inflate transaction superseded by user navigation", async () => {
		let resolve!: () => void;
		const waiting = new Promise<void>(done => {
			resolve = done;
		});
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: { ...panel, loader: () => waiting },
						other: panel,
						target: panel,
						user: panel,
					},
				},
			},
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const { router } = await mount(app, "/target");
		await act(async () => {
			await router.navigate({ to: "/user" });
			resolve();
			await waiting;
		});
		expect(router.state.location.pathname).toBe("/user");
	});

	it("stops replay after the shell unmounts while a chain loader is pending", async () => {
		let resolve!: () => void;
		const waiting = new Promise<void>(done => {
			resolve = done;
		});
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: { ...panel, loader: () => waiting },
						other: panel,
						target: panel,
					},
				},
			},
			root: function Root({ app }) {
				useInflate(app);
				return null;
			},
		});
		const { router } = await mount(app, "/target");
		await act(async () => {
			dispose?.();
			dispose = undefined;
			resolve();
			await waiting;
		});
		expect(router.history.location.state.__TSR_index).toBe(0);
		expect(router.history.location.pathname).toBe("/feed");
	});

	it("replays deep modal history exactly once and preserves user/overlay state", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: panel,
						other: {
							...panel,
							modals: { a: { component: () => null, modals: { b: () => null } } },
						},
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				useInflate(app);
				return null;
			},
		});
		const history = createMemoryHistory({ initialEntries: ["/other/a/b?tab=x#anchor"] });
		history.replace("/other/a/b?tab=x#anchor", {
			custom: 1,
			"vkma:modal": { props: { x: 2 } },
		});
		const router = createRouter({
			routeTree: app.routeTree,
			routeMasks: app.routeMasks,
			history,
		});
		await router.load();
		const root = createRoot(document.createElement("div"));
		dispose = () => root.unmount();
		await act(async () => {
			root.render(<RouterProvider router={router} />);
		});
		expect(router.history.location.state.__TSR_index).toBe(3);
		expect(router.state.location.state).toMatchObject({
			custom: 1,
			"vkma:modal": { props: { x: 2 } },
		});
		await act(async () => {
			nav.back();
		});
		expect(router.state.location.pathname).toBe("/other/a");
		expect(router.history.location.state.__tempLocation?.href).toBe("/other/a?tab=x#anchor");
		await act(async () => {
			nav.back();
		});
		expect(router.state.location.pathname).toBe("/other");
		expect(router.state.location.href).toBe("/other?tab=x#anchor");
		await act(async () => {
			nav.back();
		});
		expect(router.state.location.pathname).toBe("/feed");
	});
	it("replaces global and local modal retargets, but pushes nested routes", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: {
							...panel,
							modals: {
								local: { component: () => null, modals: { nested: () => null } },
							},
						},
					},
				},
			},
			modals: { a: () => null, b: () => null },
			root: function Root() {
				nav = useNavigator();
				return null;
			},
		});
		const { router } = await mount(app);
		await act(async () => {
			await nav.showGlobalModal("a");
		});
		expect(router.history.location.state.__TSR_index).toBe(1);
		await act(async () => {
			await nav.showGlobalModal("b");
		});
		expect(router.history.location.state.__TSR_index).toBe(1);
		await act(async () => {
			await nav.showModal({ to: "/feed/local" });
		});
		expect(router.state.location.search.modal).toBeUndefined();
		expect(router.history.location.state.__TSR_index).toBe(1);
		await act(async () => {
			await nav.showModal({ to: "/feed/local/nested" });
		});
		expect(router.history.location.state.__TSR_index).toBe(2);
		await act(async () => {
			await nav.showGlobalModal("a");
		});
		expect(router.state.location.pathname).toBe("/feed");
		expect(router.state.matches.some(match => match.routeId.endsWith("/local"))).toBe(false);
		await act(async () => {
			nav.backToFirst();
		});
		expect(router.state.location.href).toBe("/feed");
	});

	it("dismisses a first-entry global deep link without losing the panel or other search", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const app = createApp({
			views: { feed: { panels: { feed: panel } } },
			modals: { a: () => null },
			root: function Root() {
				nav = useNavigator();
				return null;
			},
		});
		const { router } = await mount(app, "/feed?modal=a&tab=1#anchor");
		await act(async () => {
			nav.hideModal();
		});
		expect(router.state.location.href).toBe("/feed?tab=1#anchor");
	});

	it("keeps outgoing modal props scoped to their entry, including matched ancestors", async () => {
		let nav!: ReturnType<typeof useNavigator>;
		const seen: Record<string, unknown> = {};
		const entry = (id: string) => () => {
			seen[id] = useModalProps();
			return <span>{id}</span>;
		};
		const app = createApp({
			views: {
				feed: {
					panels: {
						feed: {
							...panel,
							modals: {
								a: { component: entry("a"), modals: { child: entry("child") } },
								b: entry("b"),
							},
						},
					},
				},
			},
			root: function Root({ app }) {
				nav = useNavigator();
				return <Modals entries={app.modals} exitDuration={1} />;
			},
		});
		await mount(app);
		await act(async () => {
			await nav.showModal({ to: "/feed/a", props: { a: 1 } });
		});
		await act(async () => {
			await nav.showModal({ to: "/feed/a/child", props: { child: 2 } });
		});
		expect(seen["a"]).toEqual({ a: 1 });
		await act(async () => {
			await new Promise(resolve => setTimeout(resolve, 10));
		});
		expect(seen["child"]).toEqual({ child: 2 });
		await act(async () => {
			nav.back();
		});
		expect(seen["child"]).toEqual({ child: 2 });
		await act(async () => {
			await new Promise(resolve => setTimeout(resolve, 10));
		});
		await act(async () => {
			await nav.showModal({ to: "/feed/b", props: { b: "different" } });
		});
		expect(seen["a"]).toEqual({ a: 1 });
		await act(async () => {
			await new Promise(resolve => setTimeout(resolve, 10));
		});
		expect(seen["b"]).toEqual({ b: "different" });
		await act(async () => {
			await nav.showModal({ to: "/feed/b", props: { b: "live" } });
		});
		expect(seen["b"]).toEqual({ b: "live" });
	});

	it("preserves disabled, target and composed host handlers in links", async () => {
		let received: any;
		const click = vi.fn();
		const hover = vi.fn();
		const Link = createVkLink((props: any) => {
			received = props;
			return null;
		});
		const app = createApp({
			views: { feed: { panels: { feed: panel, other: panel } } },
			root: () => (
				<Link
					page={{ path: "other" }}
					disabled
					target="_blank"
					onClick={click}
					onMouseEnter={hover}
				/>
			),
		});
		const { router } = await mount(app);
		expect(received.disabled).toBe(true);
		expect(received.target).toBe("_blank");
		const event = {
			button: 0,
			timeStamp: performance.now(),
			defaultPrevented: false,
			preventDefault() {
				this.defaultPrevented = true;
			},
			persist() {},
		};
		await act(async () => {
			received.onClick(event);
		});
		expect(router.state.location.pathname).toBe("/feed");
		expect(click).toHaveBeenCalledOnce();
		received.onMouseEnter({ ...event, currentTarget: { getAttribute: () => null } });
		expect(hover).toHaveBeenCalledOnce();
	});

	it.each(["target", "modifier", "prevented", "plain"] as const)(
		"preserves native link semantics: %s",
		async mode => {
			let received: any;
			const click = vi.fn((event: { preventDefault(): void }) => {
				if (mode === "prevented") {
					event.preventDefault();
				}
			});
			const focus = vi.fn();
			const Link = createVkLink((props: any) => {
				received = props;
				return null;
			});
			const app = createApp({
				views: { feed: { panels: { feed: panel, other: panel } } },
				root: () => (
					<Link
						page={{ path: "other" }}
						target={mode === "target" ? "_blank" : undefined}
						onClick={click}
						onFocus={focus}
					/>
				),
			});
			const { router } = await mount(app);
			const event = {
				currentTarget: document.createElement("a"),
				button: 0,
				ctrlKey: mode === "modifier",
				timeStamp: performance.now(),
				defaultPrevented: false,
				preventDefault() {
					this.defaultPrevented = true;
				},
				persist() {},
			};
			await act(async () => {
				received.onClick(event);
			});
			expect(router.state.location.pathname).toBe(mode === "plain" ? "/other" : "/feed");
			expect(click).toHaveBeenCalledOnce();
			received.onFocus({ ...event, defaultPrevented: false });
			expect(focus).toHaveBeenCalledOnce();
		},
	);

	it("merges custom static data without losing reserved panel metadata", async () => {
		const app = createApp({
			views: {
				feed: {
					panels: { feed: { ...panel, staticData: { label: "Feed", panel: "wrong" } } },
				},
			},
			root: () => null,
		});
		const { router } = await mount(app);
		expect(router.routesById[app.panels["feed/feed"].routeId]!.options.staticData).toEqual({
			label: "Feed",
			panel: "feed/feed",
		});
	});
});
