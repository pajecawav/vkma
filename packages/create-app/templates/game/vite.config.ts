import { vkmaDevtools } from "@vkma.dev/devtools";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig } from "vite";

export default defineConfig({
	// Keep assets relative when hosting the game in a subdirectory.
	base: "./",
	plugins: [vkmaDevtools({ mcp: false }), vkmaTunnel({ enabled: false })],
});
