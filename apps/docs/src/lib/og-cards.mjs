/** @type {Map<string, { art: string, title: [string, string], subtitle: string }>} */
export const guideCards = new Map([
	[
		"create-vk-mini-app",
		{
			art: "mini-app",
			title: ["Первый", "VK Mini App"],
			subtitle: "React + Vite · Запуск внутри VK",
		},
	],
	[
		"en/create-vk-mini-app",
		{
			art: "mini-app",
			title: ["Your first", "VK Mini App"],
			subtitle: "React + Vite · Run inside VK",
		},
	],
	[
		"publish-vk-html5-game",
		{
			art: "game",
			title: ["HTML5-игра", "во ВКонтакте"],
			subtitle: "VK Games · От запуска до каталога",
		},
	],
	[
		"en/publish-vk-html5-game",
		{
			art: "game",
			title: ["HTML5 game", "on VK"],
			subtitle: "VK Games · From launch to listing",
		},
	],
]);

/** Path relative to public/ and dist/. */
export const ogImagePath = id =>
	guideCards.has(id) ? `og/${id.replaceAll("/", "-")}.png` : "og.png";
