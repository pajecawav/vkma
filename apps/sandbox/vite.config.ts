import react from "@vitejs/plugin-react";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
	plugins: [
		react(),
		vkmaTunnel({
			enabled: mode === "tunnel",
		}),
	],
}));
