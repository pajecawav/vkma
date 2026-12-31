import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

// Astro's static preview drops user Vite plugins and ignores _headers. Use
// Vite's preview directly so only text assets get an explicit UTF-8 charset.
export default defineConfig({
	appType: "custom",
	preview: { port: 4321 },
	plugins: [
		{
			name: "vkma:docs-preview",
			configurePreviewServer({ config, middlewares }) {
				const dist = resolve(config.root, config.build.outDir);
				const ru = readFileSync(resolve(dist, "404.html"));
				const en = readFileSync(resolve(dist, "en/404.html"));
				middlewares.use((req, res, next) => {
					const path = req.url.split("?")[0];
					if (path.endsWith(".md") || path.endsWith(".txt")) {
						const type = path.endsWith(".md") ? "text/markdown" : "text/plain";
						res.setHeader("Content-Type", `${type}; charset=utf-8`);
					}
					// Both /bridge and /bridge/ refer to the same built article.
					if (/^\/[\w/-]*$/.test(path)) {
						const index = `${path.replace(/\/$/, "")}/index.html`;
						if (existsSync(dist + index)) {
							req.url = index;
						}
					}
					next();
				});
				// Vite runs the returned hook after its static file middleware.
				return () => {
					middlewares.use((req, res) => {
						res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
						res.end(req.url.startsWith("/en/") ? en : ru);
					});
				};
			},
		},
	],
});
