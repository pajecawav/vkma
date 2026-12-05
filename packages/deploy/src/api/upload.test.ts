import { describe, expect, it } from "vitest";
import { DeployError } from "../errors.ts";
import { createFetchSpy, sequence, instantSleep } from "../test-utils.ts";
import { uploadBundle } from "./upload.ts";

const ARCHIVE = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5]);

describe("uploadBundle", () => {
	it("POSTs a correct multipart body with the file field", async () => {
		const spy = createFetchSpy(() => ({ body: { ticket: "t-1" } }));
		const progress: { sent: number; total: number }[] = [];
		const result = await uploadBundle("https://upload.vk/", ARCHIVE, {
			fetchImpl: spy.fetchImpl,
			onProgress: (sent, total) => progress.push({ sent, total }),
			progressIntervalMs: 0,
		});

		expect(result).toEqual({ ticket: "t-1" });
		expect(spy.calls[0]?.init?.redirect).toBe("error");
		const call = spy.calls[0];
		expect(call?.init?.method).toBe("POST");
		const headers = (call?.init?.headers ?? {}) as Record<string, string>;
		const contentType = headers["content-type"] ?? "";
		expect(contentType).toMatch(/^multipart\/form-data; boundary=----vkmaDeploy[0-9a-f]+$/);
		const boundary = contentType.split("boundary=")[1] ?? "";
		const bodyText = new TextDecoder().decode(call?.bodyBytes ?? new Uint8Array());
		expect(bodyText.startsWith(`--${boundary}\r\n`)).toBe(true);
		expect(bodyText).toContain(
			'Content-Disposition: form-data; name="file"; filename="build.zip"',
		);
		expect(bodyText).toContain("Content-Type: application/zip");
		expect(bodyText.endsWith(`\r\n--${boundary}--\r\n`)).toBe(true);
		expect(Number(headers["content-length"] ?? "0")).toBe(
			(call?.bodyBytes ?? new Uint8Array()).length,
		);
		expect(bodyText).toContain(new TextDecoder().decode(ARCHIVE));
		const completions = progress.filter(entry => entry.sent === entry.total);
		expect(completions.length).toBe(1);
		expect(progress.at(-1)).toEqual({
			sent: (call?.bodyBytes ?? new Uint8Array()).length,
			total: (call?.bodyBytes ?? new Uint8Array()).length,
		});
	});

	it("retries on 5xx and succeeds", async () => {
		const spy = createFetchSpy(sequence({ status: 502, body: "boom" }, { body: { ok: 1 } }));
		const result = await uploadBundle("https://upload.vk/", ARCHIVE, {
			fetchImpl: spy.fetchImpl,
			sleep: instantSleep,
			backoffBaseMs: 0,
		});
		expect(result).toEqual({ ok: 1 });
		expect(spy.calls.length).toBe(2);
	});

	it("sends a complete streaming multipart body with native fetch", async () => {
		let received: { bytes: Buffer; length: number } | undefined;
		const server = createServer((request, response) => {
			const chunks: Buffer[] = [];
			request.on("data", (chunk: Buffer) => chunks.push(chunk));
			request.on("end", () => {
				received = {
					bytes: Buffer.concat(chunks),
					length: Number(request.headers["content-length"]),
				};
				response.end(JSON.stringify({ ok: 1 }));
			});
		});
		try {
			server.listen(0, "127.0.0.1");
			await once(server, "listening");
			const address = server.address();
			if (address === null || typeof address === "string") {
				throw new Error("Missing test server address");
			}
			await expect(
				uploadBundle("https://upload.example/", ARCHIVE, {
					fetchImpl: (_url, init) => fetch(`http://127.0.0.1:${address.port}/`, init),
				}),
			).resolves.toEqual({ ok: 1 });
			expect(received?.bytes.length).toBe(received?.length);
			expect(received?.bytes.indexOf(ARCHIVE)).toBeGreaterThan(0);
		} finally {
			server.close();
		}
	});

	it("fails immediately on non-retriable statuses", async () => {
		const spy = createFetchSpy(() => ({ status: 403, body: "denied" }));
		await expect(
			uploadBundle("https://upload.vk/", ARCHIVE, {
				fetchImpl: spy.fetchImpl,
				sleep: instantSleep,
			}),
		).rejects.toSatisfy((error: unknown) => (error as DeployError).code === "HTTP_403");
		expect(spy.calls.length).toBe(1);
	});

	it("rejects HTML responses", async () => {
		const spy = createFetchSpy(() => ({ body: "<html>no</html>" }));
		await expect(
			uploadBundle("https://upload.vk/", ARCHIVE, {
				fetchImpl: spy.fetchImpl,
				sleep: instantSleep,
			}),
		).rejects.toSatisfy((error: unknown) => (error as DeployError).code === "E_HTML_RESPONSE");
	});

	it("keeps progress at the last reported value when an aborted request drains its body", async () => {
		const controller = new AbortController();
		const progress: number[] = [];
		let sentAtAbort = 0;
		await expect(
			uploadBundle("https://upload.vk/", new Uint8Array(1024 * 1024), {
				signal: controller.signal,
				progressIntervalMs: 0,
				onProgress: (sent, total) => {
					progress.push(sent / total);
					if (!controller.signal.aborted) {
						sentAtAbort = sent / total;
						controller.abort();
					}
				},
				fetchImpl: async (_url, init) => {
					// Fetch may keep consuming the request body after cancellation.
					const body = init?.body;
					if (!(body instanceof ReadableStream)) {
						throw new Error("Expected a streaming upload body");
					}
					const reader = body.getReader();
					while (!(await reader.read()).done) {
						// Drain any buffered request data.
					}
					throw new DOMException("Aborted", "AbortError");
				},
			}),
		).rejects.toSatisfy((error: unknown) => (error as DeployError).kind === "aborted");
		expect(sentAtAbort).toBeGreaterThan(0);
		expect(sentAtAbort).toBeLessThan(1);
		expect(progress).toEqual([sentAtAbort]);
	});

	it("reports aborted uploads", async () => {
		const spy = createFetchSpy(() => ({ body: {} }));
		const controller = new AbortController();
		controller.abort();
		await expect(
			uploadBundle("https://upload.vk/", ARCHIVE, {
				fetchImpl: spy.fetchImpl,
				sleep: instantSleep,
				signal: controller.signal,
			}),
		).rejects.toSatisfy((error: unknown) => (error as DeployError).kind === "aborted");
	});
});
import { once } from "node:events";
import { createServer } from "node:http";
