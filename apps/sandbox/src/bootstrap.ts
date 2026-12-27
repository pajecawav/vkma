import { bootstrapInspector } from "./inspector";

// Keep even transitive imports of @vkma.dev/bridge behind the collector.
void bootstrapInspector().then(async state => {
	const { mount } = await import("./main");
	mount(state);
});
