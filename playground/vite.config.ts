import react from "@vitejs/plugin-react";
import { vkmaDevtools } from "@vkma.dev/devtools";
import { defineConfig } from "vite";

const initiator = process.env.VKMA_INITIATOR === "0" ? false : undefined;

/** One permanent manual-e2e app. The public tunnel is opt-in. */
export default defineConfig({
	plugins: [
		react(),
		...(process.env.VKMA_HUB === "1"
			? [
					(await import("@vitejs/devtools")).DevTools(),
					vkmaDevtools({ hub: true, initiator }),
				]
			: [
					vkmaDevtools({
						initiator,
						mcp: process.env.VKMA_MCP === "1",
						fabPosition: process.env.VKMA_FAB === "1" ? "bottom-left" : undefined,
					}),
				]),
		...(process.env.VKMA_TUNNEL === "1"
			? [(await import("@vkma.dev/tunnel/vite")).vkmaTunnel({ qr: true })]
			: []),
	],
});
