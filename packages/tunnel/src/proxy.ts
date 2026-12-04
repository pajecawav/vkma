/**
 * Loopback HTTP proxy for opentunnel. Rewrite the tunnel authority only
 * in request headers; body bytes and upgraded streams belong to the app.
 */
import http from "node:http";
import type { Socket } from "node:net";

const LOCALHOST_SUFFIX = ".localhost";

export function localhostAliasFor(hostname: string): string | undefined {
	if (hostname.length <= LOCALHOST_SUFFIX.length) {
		return undefined;
	}
	const alias = hostname.slice(0, hostname.length - LOCALHOST_SUFFIX.length) + LOCALHOST_SUFFIX;
	return /^[a-z0-9][a-z0-9.-]*\.localhost$/.test(alias) ? alias : undefined;
}

export interface ForwardProxy {
	readonly port: number;
	close(): Promise<void>;
}

export interface ForwardProxyOptions {
	readonly targetHost: string;
	readonly targetPort: number;
	readonly tunnelHostname: string;
	readonly localhostAlias: string;
}

function rewriteHeaders(raw: string[], options: ForwardProxyOptions): string[] {
	const hostname = options.tunnelHostname.toLowerCase();
	const rewriteAuthority = (authority: string): string =>
		authority.replace(/^([a-z0-9.-]+)(:\d+)?$/i, (value, host: string, port = "") => {
			const lower = host.toLowerCase();
			if (lower !== hostname && !lower.endsWith(`.${hostname}`)) {
				return value;
			}
			return host.slice(0, host.length - hostname.length) + options.localhostAlias + port;
		});
	const headers = [...raw];
	for (let index = 0; index + 1 < headers.length; index += 2) {
		const key = headers[index]?.toLowerCase();
		const value = headers[index + 1] ?? "";
		if (key === "host") {
			headers[index + 1] = rewriteAuthority(value);
		} else if (key === "origin" || key === "referer") {
			headers[index + 1] = value.replace(
				/^(https?:\/\/)([^/?#]+)/i,
				(_match, scheme: string, authority: string) => scheme + rewriteAuthority(authority),
			);
		}
	}
	return headers;
}

function pipeMessage(
	from: http.IncomingMessage,
	to: http.ClientRequest | http.ServerResponse,
): void {
	from.once("error", error => to.destroy(error));
	from.once("end", () => {
		if (from.rawTrailers.length > 0) {
			to.addTrailers(from.trailers);
		}
	});
	from.pipe(to);
}

function forwardResponse(from: http.IncomingMessage, to: http.ServerResponse): void {
	to.writeHead(from.statusCode ?? 502, from.statusMessage, from.rawHeaders);
	pipeMessage(from, to);
}

export function startForwardProxy(options: ForwardProxyOptions): Promise<ForwardProxy> {
	const agent = new http.Agent({ keepAlive: true });
	const sockets = new Set<Socket>();
	const openUpstream = (request: http.IncomingMessage, upgrade = false): http.ClientRequest =>
		http.request({
			host: options.targetHost,
			port: options.targetPort,
			method: request.method,
			path: request.url,
			headers: rewriteHeaders(request.rawHeaders, options),
			agent: upgrade ? false : agent,
		});

	const server = http.createServer((request, response) => {
		const upstream = openUpstream(request);
		upstream.once("response", from => forwardResponse(from, response));
		upstream.once("error", () => response.destroy());
		response.once("close", () => {
			if (!response.writableFinished) {
				upstream.destroy();
			}
		});
		pipeMessage(request, upstream);
	});
	server.on("connection", socket => {
		sockets.add(socket);
		socket.once("close", () => sockets.delete(socket));
	});
	server.on("upgrade", (request, client, clientHead) => {
		const upstream = openUpstream(request, true);
		const onClientClose = (): void => {
			upstream.destroy();
		};
		client.once("close", onClientClose);
		client.on("error", onClientClose);
		upstream.once("error", () => client.destroy());
		upstream.once("response", from => {
			// A refused upgrade is an ordinary HTTP response. End this
			// connection because the incoming parser already detached.
			const response = new http.ServerResponse(request);
			response.shouldKeepAlive = false;
			response.assignSocket(request.socket);
			response.once("finish", () => client.end());
			forwardResponse(from, response);
		});
		upstream.once("upgrade", (response, target, targetHead) => {
			client.off("close", onClientClose);
			client.off("error", onClientClose);
			client.once("close", () => target.destroy());
			client.on("error", () => target.destroy());
			target.once("close", () => client.destroy());
			target.on("error", () => client.destroy());
			const headers = [
				`HTTP/${response.httpVersion} ${String(response.statusCode)} ${response.statusMessage ?? ""}`,
			];
			for (let index = 0; index < response.rawHeaders.length; index += 2) {
				headers.push(
					`${response.rawHeaders[index] ?? ""}: ${response.rawHeaders[index + 1] ?? ""}`,
				);
			}
			client.write(`${headers.join("\r\n")}\r\n\r\n`, "latin1");
			if (targetHead.length > 0) {
				client.write(targetHead);
			}
			if (clientHead.length > 0) {
				target.write(clientHead);
			}
			client.pipe(target).pipe(client);
		});
		pipeMessage(request, upstream);
	});

	return new Promise<ForwardProxy>((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address !== null ? address.port : 0;
			let closing: Promise<void> | undefined;
			resolve({
				port,
				close: () =>
					(closing ??= new Promise<void>(resolveClose => {
						server.close(() => resolveClose());
						agent.destroy();
						for (const socket of sockets) {
							socket.destroy();
						}
					})),
			});
		});
	});
}
