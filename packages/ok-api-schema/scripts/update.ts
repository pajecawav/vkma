import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extractRequest, methodPages } from "./extract.ts";

// Only this explicit refresh reads the network. A previously downloaded
// menu.json + <method>.html directory can also be replayed offline.
const directory = process.argv[2];
async function source(path: string, file: string) {
	if (directory) {
		return readFileSync(`${directory}/${file}`, "utf8");
	}
	const response = await fetch(`https://apiok.ru${path}`, {
		signal: AbortSignal.timeout(20_000),
	});
	if (!response.ok) {
		throw new Error(`${path}: HTTP ${response.status}`);
	}
	return response.text();
}

const pages = methodPages(JSON.parse(await source("/res/menu.json", "menu.json")));
const requests = [];
for (const { title, url } of pages) {
	requests.push(extractRequest(title, await source(url, `${title}.html`)));
}
const schema = {
	$schema: "https://json-schema.org/draft/2020-12/schema",
	title: "Odnoklassniki REST request (method-specific parameters)",
	$ref: "#/$defs/OkRequest",
	$defs: { OkRequest: { anyOf: requests } },
};
mkdirSync("schema", { recursive: true });
writeFileSync("schema/requests.json", JSON.stringify(schema, null, "\t") + "\n");
console.log(`Updated ${requests.length} OK REST methods`);
