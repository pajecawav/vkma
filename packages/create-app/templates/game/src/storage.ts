import bridge from "@vkma.dev/bridge";

const key = "diamond_best";
const options = { timeout: 4000 };

export async function loadBest(): Promise<number> {
	let value;
	if (bridge.isStandalone()) {
		value = localStorage.getItem(key);
	} else {
		// Init must be the first message sent to VK.
		const { result } = await bridge.send("VKWebAppInit", undefined, options);
		if (!result) {
			throw new Error("VKWebAppInit failed");
		}
		const { keys } = await bridge.send("VKWebAppStorageGet", { keys: [key] }, options);
		value = keys[0]?.value;
	}
	const score = Number(value);
	return Number.isSafeInteger(score) && score > 0 ? score : 0;
}

export async function saveBest(score: number): Promise<void> {
	const value = String(score);
	if (bridge.isStandalone()) {
		localStorage.setItem(key, value);
	} else {
		await bridge.send("VKWebAppStorageSet", { key, value }, options);
	}
}
