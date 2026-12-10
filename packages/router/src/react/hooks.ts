import { useMatch, useRouter, useRouterState } from "@tanstack/react-router";
import { useContext, useEffect, useRef } from "react";
import { canonicalHrefOf, historyIndexOf } from "../core/history-location.ts";
import { looseRouteOf } from "../core/loose-route.ts";
import {
	applyLocation,
	initialPanelsStack,
	type PanelsStackState,
	panelsHistoryOf,
} from "../core/panels-stack.ts";
import { readModalState, readPopoutState } from "../core/state-keys.ts";
import { ModalPropsContext } from "./modal-context.ts";
import { panelSwipeStore } from "./panel-swipe.ts";

/**
 * The departing-panel freeze (spike 1): raw TanStack data hooks throw
 * `Invariant failed: Could not find an active match` when the panel's
 * route stops matching while VKUI still keeps the panel mounted during the
 * back animation. The error flies past the router's error boundary and
 * remounts the whole tree. These hooks never throw and retain the last
 * resolved value while the panel is mounted but unmatched.
 *
 * Pass the TYPED panel handle (`app.panels["feed/post/$id"]`). Params /
 * search / loaderData are derived from the panel's declared options
 * (validateSearch return, loader return, $param path segments). A plain
 * route-id string also works, with loose types.
 */

/**
 * Structural twin of the preset's `PanelHandle`. The phantom `types`
 * member carries the panel's data types without coupling this layer to
 * the preset.
 */
export interface PanelRef<
	TParams = Record<string, string>,
	TSearch = Record<string, unknown>,
	TLoaderData = unknown,
> {
	readonly routeId: string;
	readonly types?: { params: TParams; search: TSearch; loaderData: TLoaderData };
}

export function useLastWhileUndefined<T>(value: T | undefined): T | undefined {
	const ref = useRef(value);
	if (value !== undefined) {
		// the retain-last trick writes during render on purpose: the panel
		// stays mounted through the back animation and must not lose its
		// data (see the freeze-semantics doc block above)
		// eslint-disable-next-line react/refs
		ref.current = value;
	}
	// eslint-disable-next-line react/refs
	return value === undefined ? ref.current : value;
}

/** Shared body of the panel data hooks. They differ only in the match field. */
function usePanelMatchField(
	refOrFrom: PanelRef | string,
	field: "params" | "search" | "loaderData",
): unknown {
	const routeId = typeof refOrFrom === "string" ? refOrFrom : refOrFrom.routeId;
	const match = useMatch({ from: routeId, shouldThrow: false } as never);
	return useLastWhileUndefined(
		(match as unknown as Record<string, unknown> | undefined)?.[field],
	);
}

export function usePanelParams<P extends Record<string, string>>(
	ref: PanelRef<P | undefined, any, any>,
): P;
export function usePanelParams(from: string): Record<string, string>;
export function usePanelParams(refOrFrom: PanelRef | string): unknown {
	return usePanelMatchField(refOrFrom, "params") ?? {};
}

export function usePanelSearch<S>(ref: PanelRef<any, S | undefined, any>): S | undefined;
export function usePanelSearch(from: string): Record<string, unknown>;
export function usePanelSearch(refOrFrom: PanelRef | string): unknown {
	return usePanelMatchField(refOrFrom, "search");
}

export function usePanelLoaderData<D>(ref: PanelRef<any, any, D | undefined>): D | undefined;
export function usePanelLoaderData(from: string): unknown;
export function usePanelLoaderData(refOrFrom: PanelRef | string): unknown {
	return usePanelMatchField(refOrFrom, "loaderData");
}

/**
 * Structural twin of the preset's overlay handles (the same trick as
 * `PanelRef`): anything carrying a `types.props` phantom — a modal
 * handle from a panel definition, a `defineGlobalModal` definition.
 */
export interface ModalRef<TProps = unknown> {
	readonly types?: { props: TProps };
}

/**
 * Runtime props of the open modal: `showModal(handle, { props })` /
 * `showGlobalModal(def, { props })` stash them in `history.state` (so
 * they survive reload and back/forward) and the modal entry component
 * reads them here. Serializable values only (structured clone); same
 * freeze semantics as the panel hooks. The departing modal keeps its
 * last props while it animates out.
 *
 * Pass the TYPED handle (`useModalProps(meetingPanel.modals.share)`) —
 * the props type flows from the declaration's phantom. The bare generic
 * form stays for untyped/loose declarations.
 */
export function useModalProps<TProps>(ref: ModalRef<TProps>): TProps | undefined;
export function useModalProps<T = unknown>(): T | undefined;
export function useModalProps(_ref?: ModalRef): unknown {
	// the handle is a TYPE-LEVEL anchor only: the props ride history.state
	void _ref;
	const modal = useRouterState({ select: state => readModalState(state.location.state) });
	const scoped = useContext(ModalPropsContext);
	const unscoped = useLastWhileUndefined(modal?.props);
	return scoped !== null ? scoped.props : unscoped;
}

/** Actual global coordinate, including a failed foreign view's boundary. */
function panelCoordinateOf(
	router: ReturnType<typeof useRouter>,
	matches: readonly { routeId: string }[],
): string | undefined {
	let fallback: string | undefined;
	for (const match of matches.toReversed()) {
		const route = looseRouteOf(router, match.routeId);
		const panel = route?.options.staticData?.panel;
		if (panel !== undefined) {
			return panel;
		}
		// A failed view may prevent its panel from matching. It is still a
		// real foreign-view boundary for every persistently mounted View.
		fallback ??= route?.children?.find(child => child.options.staticData?.panel !== undefined)
			?.options.staticData?.panel;
	}
	return fallback;
}

/**
 * Physical-index mirror of all committed panel coordinates. Every mounted
 * mirror observes foreign views and onResolved commits, including commits
 * React batches without painting an intermediate View. Render writes remain
 * idle-gated so unresolved matches never become committed coordinates.
 */
export function usePanelsStack(activePanel: string): PanelsStackState {
	const router = useRouter();
	const snapshot = useRouterState({
		select: state => ({
			status: state.status,
			index: historyIndexOf(router),
			key: router.history.location.state.__TSR_key,
			panel: panelCoordinateOf(router, state.matches) ?? activePanel,
			overlay:
				readPopoutState(state.location.state) !== undefined ||
				typeof state.location.search.modal === "string" ||
				state.matches.some(
					match =>
						looseRouteOf(router, match.routeId)?.options.staticData?.modal !==
						undefined,
				),
		}),
	});
	const ref = useRef<PanelsStackState>(initialPanelsStack());
	useEffect(
		() =>
			router.subscribe("onResolved", event => {
				const panel = panelCoordinateOf(router, router.state.matches);
				if (panel === undefined) {
					return;
				}
				const physicalState =
					event.toLocation.maskedLocation?.state ?? event.toLocation.state;
				const overlay =
					readPopoutState(event.toLocation.state) !== undefined ||
					new URL(
						canonicalHrefOf(event.toLocation),
						"https://vkma.local",
					).searchParams.has("modal") ||
					router.state.matches.some(
						match =>
							looseRouteOf(router, match.routeId)?.options.staticData?.modal !==
							undefined,
					);
				ref.current = applyLocation(
					ref.current,
					physicalState.__TSR_index ?? 0,
					panel,
					physicalState.__TSR_key,
					overlay,
				);
			}),
		[router],
	);

	if (snapshot.status === "idle" && snapshot.panel !== "") {
		// the mirror advances during render at idle commits only — spike-2
		// semantics (the commit lands a render before matches resolve)
		// eslint-disable-next-line react/refs
		ref.current = applyLocation(
			// eslint-disable-next-line react/refs
			ref.current,
			snapshot.index,
			snapshot.panel,
			snapshot.key,
			snapshot.overlay,
		);
	}

	// eslint-disable-next-line react/refs
	return ref.current;
}

/** VKUI `View.history` prop: panels in open order. */
export function usePanelsHistory(activePanel: string): string[] {
	return panelsHistoryOf(usePanelsStack(activePanel));
}

/**
 * The deepest matched panel's route id, what "the active panel" means
 * when every panel is a permanently mounted static child.
 */
function useActivePanelRouteId(): string | null {
	const router = useRouter();
	return useRouterState({
		select: (state): string | null => {
			for (let i = state.matches.length - 1; i >= 0; i--) {
				const routeId = state.matches[i]?.routeId;
				if (routeId === undefined) {
					continue;
				}
				if (looseRouteOf(router, routeId)?.options.staticData?.panel !== undefined) {
					return routeId;
				}
			}
			return null;
		},
	});
}

/**
 * Enable/disable VKUI's in-app panel swipe. Panels can stay mounted
 * static children here, so pass the panel ref. The override applies only
 * while that panel is the deepest matched one and is released when the
 * user navigates away. Without a ref the override is app-global.
 *
 * `false` prevents panel swipes (drawing pads, drag surfaces). `true`
 * permits them only when a previous panel exists in this view. Concurrent
 * requests combine conservatively: any active `false` prevents the swipe.
 * Native host exit gestures are separate: use the native manager's
 * `setOverride` method for those.
 */
export function useEnableSwipeBack(enabled: boolean, ref?: PanelRef | string): void {
	const router = useRouter();
	const activeRouteId = useActivePanelRouteId();
	const routeId = typeof ref === "string" ? ref : ref?.routeId;
	const applies = ref === undefined ? true : routeId !== undefined && routeId === activeRouteId;
	useEffect(() => {
		if (!applies) {
			return;
		}
		return panelSwipeStore(router).register(enabled);
	}, [applies, enabled, router]);
}
