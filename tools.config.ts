import { defineConfig } from "@pajecawav/tools";

export default defineConfig({
	lint: {
		extra: {
			apps: "pnpm --filter './apps/*' --filter '@vkma.dev/playground' exec tsc --noEmit",
			packages: "pnpm -r --if-present --workspace-concurrency=1 lint:package",
		},
	},
});
