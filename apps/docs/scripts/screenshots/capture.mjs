// Run after the workspace build. Use real app entries and scaffolds, with
// deterministic data in an isolated browser. No dev server or VK login needed.
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import tailwind from "@tailwindcss/vite";
import { chromium } from "playwright";
import sharp from "sharp";
import { build, preview } from "vite";

const repo = resolve(import.meta.dirname, "../../../..");
const output = resolve(repo, "apps/docs/public/screenshots");
const presets = ["base", "vkui", "router", "game"];
// Scaffolds resolve React, VKUI and the local workspace packages from playground.
const root = await mkdtemp(resolve(repo, "playground/.shots-"));

async function prepare() {
	const input = [];
	for (const preset of presets) {
		execFileSync(process.execPath, [
			resolve(repo, "packages/create-app/dist/cli.js"),
			resolve(root, preset),
			"--preset",
			preset,
			"--pm",
			"pnpm",
			"--no-install",
			"--no-git",
		]);
		const html = resolve(root, preset, "index.html");
		const source = await readFile(html, "utf8");
		await writeFile(html, source.replaceAll('src="/src/', 'src="./src/'));
		input.push(html);
	}
	for (const [name, entry] of Object.entries({
		panel: "packages/devtools/app/src/main.tsx",
		extension: "apps/devtools-extension/src/panel/main.tsx",
		inspector: "apps/inspect/src/panel/main.tsx",
	})) {
		const html = resolve(root, `${name}.html`);
		await writeFile(
			html,
			`<!doctype html><div id="root"></div><script type="module" src="../../${entry}"></script>`,
		);
		input.push(html);
	}
	// Mount the extension's real overlay over the game with an isolated panel.
	const host = resolve(root, "host.html");
	await writeFile(
		host,
		`<!doctype html>
		<style>body{margin:0;background:#eef7ff}iframe{border:0;width:40%;height:100vh;display:block}</style>
		<iframe src="./game/"></iframe>
		<script type="module">
			import { mountFab } from "../../apps/devtools-extension/src/host/fab.ts";
			mountFab({panelUrl:"./extension.html?tab=1",position:"bottom-right"});
		</script>`,
	);
	input.push(host);
	await build({
		root,
		configFile: false,
		logLevel: "error",
		plugins: [
			tailwind(),
			{
				name: "screenshot-data",
				enforce: "pre",
				async load(id) {
					// Tailwind scans the temporary root, so explicitly include the app shell.
					if (
						id.endsWith("devtools/app/src/styles.css") ||
						id.endsWith("devtools-extension/src/panel/styles.css") ||
						id.endsWith("inspect/src/panel/styles.css")
					) {
						return `${await readFile(id, "utf8")}\n@source "./**/*.tsx";`;
					}
				},
				resolveId(id, importer) {
					if (
						(importer?.endsWith("devtools/app/src/App.tsx") && id === "./lib/rpc.ts") ||
						(importer?.endsWith("inspect/src/panel/main.tsx") &&
							id === "../host/runtime.ts") ||
						(importer?.endsWith("/src/panel/App.tsx") && id === "./connection.ts")
					) {
						return resolve(import.meta.dirname, "connection.mjs");
					}
				},
			},
		],
		build: { rolldownOptions: { input } },
	});
}

async function capture(browser, baseURL, locale) {
	const page = await browser.newPage({
		baseURL,
		viewport: { width: 800, height: 480 },
		deviceScaleFactor: 2,
		timezoneId: "UTC",
		reducedMotion: "reduce",
		colorScheme: "light",
	});
	page.setDefaultTimeout(6000);
	const errors = [];
	page.on("pageerror", error => errors.push(error));
	await page.route("**/*", route => {
		const url = new URL(route.request().url());
		if (url.origin === new URL(baseURL).origin) {
			return route.continue();
		}
		errors.push(new Error(`Unexpected external request to ${url.origin}`));
		return route.abort();
	});
	page.on("websocket", () => errors.push(new Error("Unexpected WebSocket connection")));
	await page.clock.setFixedTime(new Date("2026-03-04T12:04:24Z"));
	await page.addInitScript(lang => {
		localStorage.setItem("vkma:locale", lang);
		localStorage.setItem("vkma:section", "timeline");
		localStorage.setItem("diamond_best", "48");
		sessionStorage.setItem(
			"vkma:execute-draft",
			JSON.stringify({
				v: 1,
				target: "ba317e4c",
				name: "VKWebAppStorageGet",
				paramsText: JSON.stringify({ keys: ["diamond_best"] }, null, 2),
			}),
		);
		const storage = { get: async () => ({ "vkma:locale": lang }), set: async () => {} };
		window.browser = {
			sidePanel: {},
			storage: {
				local: storage,
				session: storage,
				onChanged: { addListener() {}, removeListener() {} },
			},
		};
		// In the extension example the embedded game reads its record from
		// the parent via Bridge. Standalone it reads localStorage instead.
		const replies = {
			VKWebAppInit: { result: true },
			VKWebAppStorageGet: { keys: [{ key: "diamond_best", value: "48" }] },
			VKWebAppGetUserInfo: { first_name: "Анна", last_name: "Волкова", id: 12345 },
		};
		window.addEventListener("message", ({ data, source }) => {
			if (data?.type !== "vk-connect" || !Object.hasOwn(replies, data.handler)) {
				return;
			}
			source.postMessage(
				{
					type: `${data.handler}Result`,
					data: { ...replies[data.handler], request_id: data.params.request_id },
				},
				location.origin,
			);
		});
	}, locale);
	async function save(name) {
		await page.mouse.move(0, 0);
		await page.evaluate(() => document.fonts.ready);
		if (errors.length) {
			throw new AggregateError(errors, `Page errors before ${name}`);
		}
		const png = await page.screenshot({ animations: "disabled" });
		await sharp(png)
			.webp({ lossless: true, effort: 6 })
			.toFile(resolve(output, `${name}.webp`));
		console.log(name);
	}

	await page.goto("panel.html");
	const row = seq => page.locator(`[data-seq="${seq}"] > button`);
	await row(2).click();
	await save(`${locale}/timeline`);
	await page.setViewportSize({ width: 1100, height: 660 });
	await page
		.getByText(locale === "ru" ? "Вызов" : "Execute", { exact: true })
		.first()
		.click();
	await page.getByTestId("send").click();
	const result = page.getByRole("status").filter({ hasText: "keys" });
	await result.getByText("keys", { exact: true }).locator("..").click();
	await result.getByText("0", { exact: true }).locator("..").click();
	await result.filter({ hasText: "48" }).waitFor();
	if (await result.evaluate(el => el.getBoundingClientRect().bottom > innerHeight)) {
		throw new Error("The result no longer fits in the Execute capture");
	}
	await save(`${locale}/execute`);
	await page.setViewportSize({ width: 800, height: 480 });
	await page.getByText(locale === "ru" ? "Клиенты" : "Clients", { exact: true }).click();
	await page.getByRole("button", { name: /Android/ }).click();
	await page.getByText("vk_platform").waitFor();
	await save(`${locale}/clients`);

	await page.setViewportSize({ width: 920, height: 540 });
	await page.goto("host.html");
	await page
		.frameLocator('iframe[src="./game/"]')
		.locator("#best")
		.filter({ hasText: "48" })
		.waitFor();
	await page.locator("[data-vkma-fab] button").click();
	await page.frameLocator("[data-vkma-fab] iframe").locator('[data-seq="2"] > button').click();
	await save(`${locale}/extension`);

	await page.setViewportSize({ width: 900, height: 540 });
	await page.goto("inspector.html");
	await row(8).click();
	await page
		.locator('[data-seq="8"]')
		.getByText(/8\.120/)
		.last()
		.waitFor();
	await save(`${locale}/inspector-timeline`);
	await page.setViewportSize({ width: 1000, height: 600 });
	await page
		.getByText(locale === "ru" ? "Вызов" : "Execute", { exact: true })
		.first()
		.click();
	await page.locator("#execute-event").fill("VKWebAppGetClientVersion");
	await page.locator("#execute-event").press("Enter");
	await page.getByTestId("send").click();
	await page.getByRole("status").filter({ hasText: "8.121" }).waitFor();
	await save(`${locale}/inspector-execute`);
	await page.setViewportSize({ width: 900, height: 540 });
	await page.getByText(locale === "ru" ? "Клиенты" : "Clients", { exact: true }).click();
	await page.getByRole("button", { name: /Android/ }).click();
	await page.getByText("vk_platform").waitFor();
	await save(`${locale}/inspector-clients`);

	if (locale === "ru") {
		await page.setViewportSize({ width: 800, height: 460 });
		await page.goto("base/");
		await page.getByText("VKWebAppGetUserInfo").click();
		await page.getByText(/Анна Волкова/).waitFor();
		await save("base");
		await page.goto("vkui/");
		await page.getByText("Анна Волкова").waitFor();
		await save("vkui");
		await page.goto("router/#/post/1");
		await page.getByText("Поделиться записью", { exact: true }).click();
		await page.getByText("Понятно").waitFor();
		await save("router");
		await page.goto("game/");
		await page.locator("#target img").waitFor();
		await save("game");
	}
	await page.close();
}

try {
	await prepare();
	const server = await preview({
		root,
		configFile: false,
		preview: { host: "127.0.0.1", port: 0 },
	});
	try {
		const browser = await chromium.launch();
		try {
			for (const lang of ["ru", "en"]) {
				await mkdir(resolve(output, lang), { recursive: true });
				await capture(browser, server.resolvedUrls.local[0], lang);
			}
		} finally {
			await browser.close();
		}
	} finally {
		await server.close();
	}
} finally {
	await rm(root, { recursive: true, force: true });
}
