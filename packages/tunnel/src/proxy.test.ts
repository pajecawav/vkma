import http from "node:http";
import net from "node:net";
import { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import { localhostAliasFor, startForwardProxy } from "./proxy.ts";

/** Raw HTTP request through a loopback socket; resolves the full response text. */
function rawRequest(
	port: number,
	request: string,
	timeoutMs = 3000,
): Promise<{ text: string; closed: boolean }> {
	return new Promise(resolve => {
		let text = "";
		let closed = false;
		const socket = net.connect({ host: "127.0.0.1", port });
		const timer = setTimeout(() => {
			socket.destroy();
			resolve({ text, closed });
		}, timeoutMs);
		timer.unref?.();
		socket.on("connect", () => socket.write(request));
		socket.on("data", (chunk: Buffer) => {
			text += chunk.toString();
		});
		socket.on("close", () => {
			closed = true;
			clearTimeout(timer);
			resolve({ text, closed });
		});
		socket.on("error", () => {
			clearTimeout(timer);
			resolve({ text, closed });
		});
	});
}

describe("localhostAliasFor", () => {
	it("builds a same-length *.localhost alias", () => {
		const alias = localhostAliasFor("m3f2vu5sb237.opentunnel.xyz");
		expect(alias).toBe("m3f2vu5sb237.open.localhost");
		expect(alias?.length).toBe("m3f2vu5sb237.opentunnel.xyz".length);
		expect(alias?.endsWith(".localhost")).toBe(true);
	});

	it("returns undefined for too-short hostnames", () => {
		expect(localhostAliasFor("a.io")).toBeUndefined();
		expect(localhostAliasFor("abc.de")).toBeUndefined();
	});
});

describe("startForwardProxy", () => {
	const TUNNEL_HOST = "abc123def456.opentunnel.xyz";
	const ALIAS = "abc123def456.open.localhost";

	it("rewrites authorities on every request on a connection", async () => {
		const server = http.createServer((request, response) => {
			response.end(
				`host-was:${String(request.headers.host)} origin:${String(request.headers.origin)} referer:${String(request.headers.referer)} custom:${String(request.headers["x-example"])}`,
			);
		});
		await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
		const { port: targetPort } = server.address() as AddressInfo;
		const proxy = await startForwardProxy({
			targetHost: "127.0.0.1",
			targetPort,
			tunnelHostname: TUNNEL_HOST,
			localhostAlias: ALIAS,
		});
		try {
			const first = `GET / HTTP/1.1\r\nHost: ${TUNNEL_HOST}\r\n\r\n`;
			const second = [
				`GET / HTTP/1.1`,
				`Host: mobile.${TUNNEL_HOST}:443`,
				`Origin: https://mobile.${TUNNEL_HOST}`,
				`Referer: https://${TUNNEL_HOST}/${TUNNEL_HOST}`,
				`X-Example: ${TUNNEL_HOST}`,
				"Connection: close",
				"\r\n",
			].join("\r\n");
			const result = await rawRequest(proxy.port, first + second);
			expect(result.text).toContain(`host-was:${ALIAS}`);
			expect(result.text).toContain(
				`host-was:mobile.${ALIAS}:443 origin:https://mobile.${ALIAS} referer:https://${ALIAS}/${TUNNEL_HOST} custom:${TUNNEL_HOST}`,
			);
		} finally {
			await proxy.close();
			await new Promise<void>(resolve => server.close(() => resolve()));
		}
	});

	it("passes a WebSocket-style upgrade through after rewriting headers", async () => {
		const server = http.createServer((_request, response) => {
			response.end("plain");
		});
		let sawUpgrade = false;
		server.on("upgrade", (request, socket, head) => {
			sawUpgrade = true;
			expect(request.headers["host"]).toBe(ALIAS);
			socket.write(
				"HTTP/1.1 101 Switching Protocols\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n",
			);
			if (head.length > 0) {
				socket.end(head);
			} else {
				socket.once("data", chunk => socket.end(chunk));
			}
		});
		await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
		const { port: targetPort } = server.address() as AddressInfo;
		const proxy = await startForwardProxy({
			targetHost: "127.0.0.1",
			targetPort,
			tunnelHostname: TUNNEL_HOST,
			localhostAlias: ALIAS,
		});
		try {
			const request = [
				"GET / HTTP/1.1",
				`Host: ${TUNNEL_HOST}`,
				"Upgrade: websocket",
				"Connection: Upgrade",
				"Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==",
				"Sec-WebSocket-Version: 13",
				"\r\n",
			].join("\r\n");
			const result = await rawRequest(proxy.port, request + TUNNEL_HOST);
			expect(sawUpgrade).toBe(true);
			expect(result.text).toContain("101 Switching Protocols");
			expect(result.text.endsWith(TUNNEL_HOST)).toBe(true);
		} finally {
			await proxy.close();
			server.closeAllConnections();
			await new Promise<void>(resolve => server.close(() => resolve()));
		}
	});

	it("forwards fixed-length and chunked request bodies unchanged", async () => {
		const server = http.createServer((request, response) => {
			let body = "";
			request.on("data", (chunk: Buffer) => {
				body += chunk.toString();
			});
			request.on("end", () => {
				response.end(`body=<${body}>`);
			});
		});
		await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
		const { port: targetPort } = server.address() as AddressInfo;
		const proxy = await startForwardProxy({
			targetHost: "127.0.0.1",
			targetPort,
			tunnelHostname: TUNNEL_HOST,
			localhostAlias: ALIAS,
		});
		/** One POST with a fixed body and no half-close — exactly what a browser sends. */
		const post = (body: string, chunked = false): Promise<string> =>
			new Promise((resolve, reject) => {
				const request = http.request(
					{
						host: "127.0.0.1",
						port: proxy.port,
						method: "POST",
						headers: {
							host: TUNNEL_HOST,
							...(chunked
								? {}
								: { "content-length": String(Buffer.byteLength(body)) }),
						},
					},
					response => {
						let text = "";
						response.on("data", (chunk: Buffer) => {
							text += chunk.toString();
						});
						response.on("end", () => resolve(text));
					},
				);
				request.setTimeout(1500, () =>
					request.destroy(new Error("request did not finish")),
				);
				request.on("error", reject);
				request.write(body);
				request.end();
			});
		try {
			const body = `hostname=${TUNNEL_HOST}&a`;
			expect(await post(body)).toBe(`body=<${body}>`);
			expect(await post(body, true)).toBe(`body=<${body}>`);
		} finally {
			await proxy.close();
			server.closeAllConnections();
			await new Promise<void>(resolve => server.close(() => resolve()));
		}
	});

	it("fails fast (connection reset) when the target refuses", async () => {
		const proxy = await startForwardProxy({
			targetHost: "127.0.0.1",
			targetPort: 1,
			tunnelHostname: TUNNEL_HOST,
			localhostAlias: ALIAS,
		});
		try {
			const outcome = await new Promise<"reset" | "hang">(resolve => {
				const socket = net.connect({ host: "127.0.0.1", port: proxy.port });
				const timer = setTimeout(() => {
					socket.destroy();
					resolve("hang");
				}, 2000);
				timer.unref?.();
				socket.on("connect", () => {
					socket.write("GET / HTTP/1.1\r\nHost: x\r\n\r\n");
				});
				socket.on("close", () => {
					clearTimeout(timer);
					resolve("reset");
				});
			});
			expect(outcome).toBe("reset");
		} finally {
			await proxy.close();
		}
	});
});
