import { createRouter, RouterProvider } from "@tanstack/react-router";
import bridge from "@vkma.dev/bridge";
import {
	createApp,
	createSwipeBackManager,
	createVkHistory,
	NotFound,
} from "@vkma.dev/router/preset";
import { VKBridgeConfigProvider } from "@vkma.dev/vkui-bridge";
import { Placeholder } from "@vkontakte/vkui";
import { createRoot } from "react-dom/client";
import { App, Inspector, LaunchInfo, views } from "./App";
import type { InspectorState } from "./inspector";
import { presetModal } from "./Library";
import { Mobile } from "./Mobile";
import { appId, serviceParams } from "./runtime";
import { TooltipProvider } from "./Tooltip";
import "@vkontakte/vkui/dist/vkui.css";
import "./styles.css";

export function mount(inspector: InspectorState) {
	const root = createRoot(document.getElementById("root")!);
	if (bridge.isStandalone() || !Number.isSafeInteger(appId) || appId <= 0) {
		root.render(<Placeholder stretched>Откройте песочницу в мини-приложении VK.</Placeholder>);
		return;
	}
	void bridge.send("VKWebAppInit", {}, { timeout: 10000 }).catch(() => {
		// The failed request remains available in the timeline.
	});
	// The Test Tool's #/base64 is a request, not a path. Keep it out of
	// history parsing until the editor rewrites it in the current format.
	const initialHash = location.hash;
	if (initialHash.startsWith("#/")) {
		history.replaceState(history.state, "", location.pathname + location.search);
	} else if (initialHash && !initialHash.startsWith("#?")) {
		// The router preserves foreign parameters in its canonical #?… form.
		history.replaceState(history.state, "", `#?${initialHash.slice(1)}`);
	}
	const app = createApp({
		root: ({ app }) => <App app={app} inspector={inspector} initialHash={initialHash} />,
		views,
		modals: {
			info: LaunchInfo,
			mobile: Mobile,
			inspector: () => <Inspector state={inspector} />,
			preset: presetModal,
		},
	});
	const router = createRouter({
		routeTree: app.routeTree,
		routeMasks: app.routeMasks,
		history: createVkHistory({ mode: "hash-param" }).history,
		defaultNotFoundComponent: NotFound,
	});
	if (bridge.isWebView()) {
		createSwipeBackManager({
			history: router.history,
			bridge: {
				subscribe: bridge.subscribe,
				send: (_, params) =>
					bridge.send(
						"VKWebAppSetSwipeSettings",
						{ history: !!params?.history, ...serviceParams() },
						{ timeout: 5000 },
					),
			},
		});
	}
	root.render(
		<VKBridgeConfigProvider>
			<TooltipProvider>
				<RouterProvider router={router} />
			</TooltipProvider>
		</VKBridgeConfigProvider>,
	);
}
