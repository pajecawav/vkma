// Exercise the running Caddyfile, including the interaction between rewrite,
// file_server, compression and response headers. No Docker needed by Vitest.
import assert from "node:assert/strict";

const origin = process.argv[2] ?? "http://localhost:8080";
const request = (path, accept, method = "GET") =>
	fetch(new URL(path, origin), { method, headers: { Accept: accept }, redirect: "manual" });

for (const [page, source] of [
	["/", "/index.md"],
	["/en/", "/en.md"],
	["/bridge", "/bridge.md"],
	["/bridge/tap/?example=1", "/bridge/tap.md"],
	["/en/bridge/tap/", "/en/bridge/tap.md"],
]) {
	const direct = await request(source, "*/*");
	assert.equal(direct.status, 200, source);
	const markdown = await request(page, "text/markdown");
	assert.equal(markdown.status, 200, page);
	assert.equal(markdown.headers.get("content-type"), "text/markdown; charset=utf-8");
	assert.match(markdown.headers.get("vary"), /(?:^|,\s*)Accept(?:,|$)/i);
	assert.deepEqual(await markdown.bytes(), await direct.bytes(), page);
}

for (const accept of ["*/*", "text/html, text/markdown", "text/markdown;q=0"]) {
	const html = await request("/bridge/tap/", accept, "HEAD");
	assert.equal(html.status, 200);
	assert.match(html.headers.get("content-type"), /^text\/html/);
	assert.match(html.headers.get("vary"), /(?:^|,\s*)Accept(?:,|$)/i);
	assert.equal(html.headers.get("x-robots-tag"), null);
}

const head = await request("/en/", "text/markdown, text/html;q=0.8", "HEAD");
assert.equal(head.headers.get("content-type"), "text/markdown; charset=utf-8");
const index = await request("/llms.txt", "text/markdown", "HEAD");
assert.match(index.headers.get("content-type"), /^text\/plain/);
const missing = await request("/en/no-such-article/", "text/markdown");
assert.equal(missing.status, 404);
assert.match(await missing.text(), /<html lang="en"/);
console.log("Docs: Caddy Markdown and HTML checks passed.");
