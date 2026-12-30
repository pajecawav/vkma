import react from "@vitejs/plugin-react";
import { vkmaDevtools } from "@vkma.dev/devtools";
import { vkmaTunnel } from "@vkma.dev/tunnel/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(async ({ command, mode, isPreview }) => {
	const devtools =
		command === "serve" &&
		!isPreview &&
		mode !== "test" &&
		["1", "true"].includes(loadEnv(mode, ".", "DEVTOOLS").DEVTOOLS);

	return {
		plugins: [
			react(),
			vkmaDevtools({
				enabled: devtools,
				alias: false,
				initiator: true,
			}),
			vkmaTunnel({ enabled: mode === "tunnel" }),
		],
	};
});
