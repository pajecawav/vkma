export interface Preset {
	readonly id: string;
	readonly title: string;
	readonly description: string;
	/** Shared stack before copying this preset's own directory. */
	readonly stack: "react" | "vkui" | "vanilla";
}

/**
 * All presets share Vite and the VK stack. Keep demo sources separate so
 * files like base's App.tsx and router's app.tsx never collide on disk.
 */
export const PRESETS: readonly Preset[] = [
	{
		id: "base",
		title: "Base",
		description: "React + Vite + @vkma.dev/bridge, devtools and deploy — no UI kit",
		stack: "react",
	},
	{
		id: "vkui",
		title: "VKUI",
		description: "Base + VKUI 8 — Epic/Tabbar navigation on local state",
		stack: "vkui",
	},
	{
		id: "router",
		title: "Router + VKUI",
		description: "Base + @vkma.dev/router + VKUI — URL-driven views, panels, modals, popouts",
		stack: "vkui",
	},
	{
		id: "game",
		title: "Game",
		description: "VK Games — 10-second diamond clicker with VK Storage, plain TypeScript",
		stack: "vanilla",
	},
];

export const DEFAULT_PRESET_ID = "router";

export function getPreset(id: string): Preset | undefined {
	return PRESETS.find(preset => preset.id === id);
}
