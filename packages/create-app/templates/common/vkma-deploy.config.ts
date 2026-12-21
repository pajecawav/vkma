import { defineDeployConfig } from "@vkma.dev/deploy";

export default defineDeployConfig({
	// Register an app or game at https://dev.vk.ru/ru/admin/apps-list and put its id here.
	appId: 0,
	staticPath: "./dist",
	endpoints: {
		mobile: "index.html",
		mvk: "index.html",
		web: "index.html",
	},
	environment: "both",
});
