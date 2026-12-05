import fs from "node:fs/promises";
import path from "node:path";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { TUNNEL_PROVIDER_IDS, type TunnelProviderId } from "../constants.ts";
import { isTunnelError } from "../errors.ts";
import { cloudflaredProvider, cloudflaredTimings } from "../providers/cloudflared.ts";
import { startForwardProxy } from "../proxy.ts";
import { fakeCloudflaredLaunches, fakeSdk, installFakeCloudflared } from "../test-utils.ts";
import { mergeRecordFile, profileFilePath, readProfileRecord } from "./identity.ts";
import { createTunnel, getTunnelProvider, tunnelProviderIds } from "./tunnel.ts";
import type { TunnelEvent } from "./types.ts";

// The resource-ownership tests run the REAL core against a fake SDK.
vi.mock("@opentunnel/client", async () => await import("../test-utils.ts"));
// Spied, not replaced: one test makes the loopback proxy fail to start.
vi.mock("../proxy.ts", async importOriginal => {
	const actual = await importOriginal<typeof import("../proxy.ts")>();
	return { ...actual, startForwardProxy: vi.fn(actual.startForwardProxy) };
});

describe("getTunnelProvider", () => {
	it("knows opentunnel", () => {
		expect(getTunnelProvider("opentunnel").id).toBe("opentunnel");
	});

	it("rejects unknown providers with a config error", () => {
		try {
			getTunnelProvider("ngrok");
			expect.unreachable("expected a throw");
		} catch (error) {
			expect(isTunnelError(error)).toBe(true);
			expect((error as { kind: string }).kind).toBe("config");
			expect((error as { code?: string }).code).toBe("E_UNKNOWN_PROVIDER");
		}
	});

	it("ships the two providers, opentunnel first (the default)", () => {
		expect(tunnelProviderIds()).toEqual(["opentunnel", "cloudflared"]);
	});

	it("keeps the registry and the provider id list in lockstep, both ways", () => {
		// The list feeds the config enumeration and the public type; the
		// registry decides what runs. Neither may know an id the other lacks.
		const alphabetical = (left: string, right: string): number => left.localeCompare(right);
		expect([...tunnelProviderIds()].toSorted(alphabetical)).toEqual(
			[...TUNNEL_PROVIDER_IDS].toSorted(alphabetical),
		);
		expect(getTunnelProvider("cloudflared")).toBe(cloudflaredProvider);
	});
});

describe("createTunnel option validation", () => {
	it("rejects an invalid port before touching the network", async () => {
		await expect(createTunnel({ port: 0 })).rejects.toThrow(/port/i);
		await expect(createTunnel({ port: 70000 })).rejects.toThrow(/port/i);
	});

	it("rejects an invalid route before touching the network", async () => {
		await expect(
			createTunnel({ port: 5173, opentunnel: { route: "Bad Route" } }),
		).rejects.toThrow(/route/i);
	});

	it("rejects an invalid profile", async () => {
		await expect(createTunnel({ port: 5173, profile: "../evil" })).rejects.toThrow(/profile/i);
	});

	it("rejects an unknown provider", async () => {
		// The type rejects this at compile time; a JavaScript caller (or a
		// stale string) still gets the runtime guard.
		await expect(
			createTunnel({ port: 5173, provider: "nope" as TunnelProviderId }),
		).rejects.toThrow(/provider/i);
	});
});

describe("createTunnel resource ownership", () => {
	let dataDir: string;

	beforeAll(async () => {
		dataDir = await fs.mkdtemp(path.join(import.meta.dirname, ".tunnel-test-data-"));
	});

	afterAll(async () => {
		await fs.rm(dataDir, { recursive: true, force: true });
	});

	beforeEach(() => {
		fakeSdk.reset();
		vi.mocked(startForwardProxy).mockClear();
	});

	/**
	 * Listening TCP servers in this worker (one test file per worker).
	 * `getActiveResourcesInfo()` reflects a closed handle one loop turn
	 * later, hence the settle.
	 */
	const listeners = async (): Promise<number> => {
		await new Promise(resolve => setTimeout(resolve, 20));
		return process.getActiveResourcesInfo().filter(name => name === "TCPServerWrap").length;
	};

	/** A complete stored identity — the path that starts the proxy BEFORE connecting. */
	async function storeIdentity(profile: string): Promise<void> {
		await mergeRecordFile(dataDir, profile, {
			id: "4bznf5jcbkct",
			hostname: fakeSdk.hostname,
			token: "token",
			privateKey: "key",
			certificate: "cert",
			chain: "chain",
			certificateExpiry: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
		});
	}

	it("closes the proxy it started when the provider fails to connect", async () => {
		await storeIdentity("leaky");
		fakeSdk.failConnect = true;
		const before = await listeners();

		await expect(
			createTunnel({ port: 5173, profile: "leaky", dataDir, env: {}, keepAlive: false }),
		).rejects.toMatchObject({ kind: "network", code: "bad_token" });

		// A listening server would keep the caller's process alive.
		expect(await listeners()).toBe(before);
	});

	it("rejects a corrupt profile before connecting or taking ownership", async () => {
		const profile = "corrupt";
		const file = profileFilePath(dataDir, profile);
		const contents = '{"provider":';
		await fs.writeFile(file, contents);
		await expect(createTunnel({ port: 5173, profile, dataDir, env: {} })).rejects.toMatchObject(
			{
				code: "E_PROFILE_READ",
			},
		);
		expect(fakeSdk.stats.attaches).toBe(0);
		expect(await fs.readFile(file, "utf8")).toBe(contents);
	});

	it("closes the bridge when the first-run proxy cannot start", async () => {
		// No stored identity: the hostname shows up during connect and the
		// proxy starts right after the attach.
		vi.mocked(startForwardProxy).mockRejectedValueOnce(new Error("listen EACCES"));
		const events: TunnelEvent[] = [];

		await expect(
			createTunnel({
				port: 5173,
				profile: "fresh",
				dataDir,
				env: {},
				keepAlive: false,
				onEvent: event => {
					events.push(event);
				},
			}),
		).rejects.toThrow("listen EACCES");

		// The bridge HAD attached — and must not be left holding the route.
		expect(fakeSdk.stats.attaches).toBe(1);
		expect(fakeSdk.stats.closes).toBe(1);
		expect(events.map(event => event.type)).toContain("stopped");
	});

	it("closes proxy and bridge together through close()", async () => {
		await storeIdentity("tidy");
		const before = await listeners();

		const handle = await createTunnel({
			port: 5173,
			profile: "tidy",
			dataDir,
			env: {},
			keepAlive: false,
		});
		expect(await listeners()).toBe(before + 1);
		await handle.close();

		expect(await listeners()).toBe(before);
		expect(fakeSdk.stats.closes).toBe(1);
	});

	it("probes the origin directly while a stored tunnel forwards through the proxy", async () => {
		await storeIdentity("watch-origin");
		const fetchMock = vi.fn(async () => new Response(null, { status: 200 }));
		vi.stubGlobal("fetch", fetchMock);
		vi.useFakeTimers();
		try {
			const handle = await createTunnel({
				host: "127.0.0.1",
				port: 4187,
				profile: "watch-origin",
				dataDir,
				env: {},
			});
			try {
				expect(fakeSdk.requests.routes["@"]).toMatch(/^127\.0\.0\.1:\d+$/);
				expect(fakeSdk.requests.routes["@"]).not.toBe("127.0.0.1:4187");
				await vi.advanceTimersByTimeAsync(20_001);
				expect(fetchMock).toHaveBeenNthCalledWith(
					1,
					"http://127.0.0.1:4187",
					expect.anything(),
				);
				expect(fetchMock).toHaveBeenNthCalledWith(2, handle.primaryUrl, expect.anything());
			} finally {
				await handle.close();
			}
		} finally {
			vi.useRealTimers();
			vi.unstubAllGlobals();
		}
	});
});

describe("the opentunnel section", () => {
	let sectionDir: string;
	/** Where a run WITHOUT an explicit `dataDir` would land: the sandbox, never the real store. */
	const sandboxEnv = { XDG_DATA_HOME: path.join(import.meta.dirname, ".tunnel-section-xdg") };

	beforeAll(async () => {
		sectionDir = await fs.mkdtemp(path.join(import.meta.dirname, ".tunnel-section-data-"));
		await fs.mkdir(sandboxEnv.XDG_DATA_HOME, { recursive: true });
	});

	afterAll(async () => {
		await fs.rm(sectionDir, { recursive: true, force: true });
		await fs.rm(sandboxEnv.XDG_DATA_HOME, { recursive: true, force: true });
	});

	beforeEach(() => {
		fakeSdk.reset();
	});

	it("carries route and api to the provider, the record and the handle", async () => {
		const handle = await createTunnel({
			port: 5173,
			profile: "routed",
			dataDir: sectionDir,
			env: sandboxEnv,
			keepAlive: false,
			opentunnel: { route: "mobile", api: "https://opentunnel.example" },
		});
		try {
			// The provider read its own section: the core passed it through.
			expect(fakeSdk.requests.api).toBe("https://opentunnel.example");
			expect(Object.keys(fakeSdk.requests.routes)).toEqual(["mobile"]);
			// …and named the route back for what the core owns.
			expect(handle.urls).toEqual({ mobile: `https://mobile.${fakeSdk.hostname}` });
			expect(handle.primaryUrl).toBe(`https://mobile.${fakeSdk.hostname}`);
			expect((await readProfileRecord(sectionDir, "routed"))?.lastRoute).toBe("mobile");
		} finally {
			await handle.close();
		}
	});

	it("a failed switch to the rewriting proxy is reported, not swallowed", async () => {
		// A first run attaches straight to the target and switches to the
		// proxy afterwards. When the bridge refuses that switch, the tunnel
		// is up but forwards the public Host header — a 403 from vite.
		fakeSdk.failSetRoutes = true;
		const warnings: string[] = [];

		const handle = await createTunnel({
			port: 5173,
			profile: "no-switch",
			dataDir: sectionDir,
			env: sandboxEnv,
			keepAlive: false,
			onWarning: message => {
				warnings.push(message);
			},
		});
		try {
			expect(handle.primaryUrl).toBe(`https://${fakeSdk.hostname}`);
			expect(warnings).toHaveLength(1);
			expect(warnings[0]).toContain("bridge is reconnecting");
			expect(warnings[0]).toContain("403");
		} finally {
			await handle.close();
		}
	});

	it("serves the apex when no section is given", async () => {
		const handle = await createTunnel({
			port: 5173,
			profile: "apex",
			dataDir: sectionDir,
			env: sandboxEnv,
			keepAlive: false,
		});
		try {
			expect(fakeSdk.requests.api).toBeUndefined();
			expect(Object.keys(fakeSdk.requests.routes)).toEqual(["@"]);
			expect(handle.primaryUrl).toBe(`https://${fakeSdk.hostname}`);
			// opentunnel caps nothing: a caller waits only as long as it chooses.
			expect(handle.closeTimeoutMs).toBeGreaterThanOrEqual(5000);
		} finally {
			await handle.close();
		}
	});
});

describe("createTunnel with the cloudflared provider", () => {
	let cfDir: string;
	/** Where a run WITHOUT an explicit `dataDir` would land: the sandbox, never the real store. */
	const sandboxEnv = { XDG_DATA_HOME: path.join(import.meta.dirname, ".tunnel-cf-test-xdg") };

	beforeAll(async () => {
		cfDir = await fs.mkdtemp(path.join(import.meta.dirname, ".tunnel-cf-test-data-"));
		await fs.mkdir(sandboxEnv.XDG_DATA_HOME, { recursive: true });
	});

	afterAll(async () => {
		await fs.rm(cfDir, { recursive: true, force: true });
		await fs.rm(sandboxEnv.XDG_DATA_HOME, { recursive: true, force: true });
	});

	const ORIGINAL_TIMINGS = {
		...cloudflaredTimings,
		respawnDelaysMs: [...cloudflaredTimings.respawnDelaysMs],
	};

	beforeEach(() => {
		Object.assign(cloudflaredTimings, {
			warmupMinDelayMs: 20,
			warmupCapMs: 400,
			warmupStepMs: 10,
			termGraceMs: 150,
			respawnDelaysMs: [10, 10, 10, 10, 10],
		});
		vi.stubGlobal(
			"fetch",
			vi.fn(async () => new Response(null, { status: 200 })),
		);
		vi.mocked(startForwardProxy).mockClear();
	});

	afterEach(() => {
		vi.unstubAllGlobals();
		Object.assign(cloudflaredTimings, ORIGINAL_TIMINGS, {
			respawnDelaysMs: [...ORIGINAL_TIMINGS.respawnDelaysMs],
		});
	});

	/** A complete opentunnel identity seeded under `profile`. */
	async function storeOpentunnelIdentity(profile: string): Promise<void> {
		await mergeRecordFile(cfDir, profile, {
			provider: "opentunnel",
			id: "4bznf5jcbkct",
			hostname: fakeSdk.hostname,
			token: "token",
			privateKey: "key",
			certificate: "cert",
			chain: "chain",
			certificateExpiry: new Date(Date.now() + 24 * 3600 * 1000).toISOString(),
		});
	}

	it("a storing run refuses a profile that belongs to opentunnel, and names the way out in order", async () => {
		await storeOpentunnelIdentity("owned");
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			TUNNEL_TOKEN: "from-env",
		});

		const failure = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "owned",
			dataDir: cfDir,
			env,
			cloudflared: { mode: "token", hostname: "app.example.com" },
		}).catch((error: unknown) => error);

		expect(failure).toMatchObject({ code: "E_PROVIDER_MISMATCH", kind: "config" });
		const message = (failure as Error).message;
		expect(message).toContain('belongs to provider "opentunnel"');
		// Another profile comes first; `reset` is offered with what it costs.
		expect(message.indexOf("Pick another profile")).toBeLessThan(
			message.indexOf("reset --profile owned"),
		);
		expect(message).toMatch(/reset --profile owned[\s\S]*does not come back/);
		// Nothing was launched and the identity is intact.
		expect(await fakeCloudflaredLaunches(path.join(cfDir, "fake-state"))).toBe(0);
		expect((await readProfileRecord(cfDir, "owned"))?.hostname).toBe(fakeSdk.hostname);
	});

	it("a Quick Tunnel runs under a profile that belongs to opentunnel and leaves its record untouched", async () => {
		await storeOpentunnelIdentity("shared");
		const file = profileFilePath(cfDir, "shared");
		const before = await fs.readFile(file, "utf8");
		const { env } = await installFakeCloudflared(cfDir, sandboxEnv);

		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "shared",
			dataDir: cfDir,
			env,
			keepAlive: false,
		});
		try {
			expect(handle.primaryUrl).toBe("https://fake-tunnel-1.trycloudflare.com");
		} finally {
			await handle.close();
		}
		// It stores nothing, so it had nothing to overwrite: byte for byte.
		expect(await fs.readFile(file, "utf8")).toBe(before);
	});

	it("refuses opentunnel on a profile that belongs to cloudflared", async () => {
		await mergeRecordFile(cfDir, "named", {
			provider: "cloudflared",
			hostname: "app.example.com",
		});

		const failure = await createTunnel({
			port: 5173,
			profile: "named",
			dataDir: cfDir,
			env: sandboxEnv,
			keepAlive: false,
		}).catch((error: unknown) => error);

		expect(failure).toMatchObject({ code: "E_PROVIDER_MISMATCH" });
		// A cloudflared record is no identity: `reset` forgets it and the
		// tunnel keeps its hostname. The hint must not promise a lost URL.
		const message = (failure as Error).message;
		expect(message).toContain('deletes what "cloudflared" stored under it');
		expect(message).toContain("when that is a minted identity");
	});

	it("a record from before the second provider is opentunnel's", async () => {
		// No `provider` field: written when there was only one provider.
		await mergeRecordFile(cfDir, "legacy", { hostname: fakeSdk.hostname, token: "token" });
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			TUNNEL_TOKEN: "from-env",
		});

		await expect(
			createTunnel({
				provider: "cloudflared",
				port: 5173,
				profile: "legacy",
				dataDir: cfDir,
				env,
				cloudflared: { mode: "token", hostname: "app.example.com" },
			}),
		).rejects.toMatchObject({ code: "E_PROVIDER_MISMATCH" });
	});

	it("an identity in the making owns its profile — no hostname yet, still opentunnel's", async () => {
		// What the SDK's `savePending` leaves when a first run is interrupted
		// while it waits for the certificate. Read through the hostname, this
		// record was invisible, and a token run took the profile over.
		const file = profileFilePath(cfDir, "in-the-making");
		const pending = {
			pending: {
				id: "1",
				hostname: "x.opentunnel.xyz",
				token: "t",
				privateKey: "k",
				csr: "c",
			},
			provider: "opentunnel",
			lastTarget: "localhost:5173",
			lastRoute: "@",
			createdAt: "2026-11-23T10:00:00.000Z",
			updatedAt: "2026-11-23T10:00:00.000Z",
		};
		await fs.writeFile(file, JSON.stringify(pending));
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			TUNNEL_TOKEN: "from-env",
		});

		const failure = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "in-the-making",
			dataDir: cfDir,
			env,
			cloudflared: { mode: "token", hostname: "app.example.com" },
		}).catch((error: unknown) => error);

		expect(failure).toMatchObject({ code: "E_PROVIDER_MISMATCH" });
		expect((failure as Error).message).toContain('belongs to provider "opentunnel"');
		// Nothing was launched and the file is byte for byte what it was.
		expect(await fakeCloudflaredLaunches(path.join(cfDir, "fake-state"))).toBe(0);
		expect(await fs.readFile(file, "utf8")).toBe(JSON.stringify(pending));
	});

	it("a run that cannot even connect leaves no record and owns no profile", async () => {
		// Token mode without a token: the provider refuses before anything
		// starts. The core had already stamped `provider: "cloudflared"`, and
		// from then on the default tunnel was refused on this project.
		const { env } = await installFakeCloudflared(cfDir, sandboxEnv);
		const tokenRun = (binaryEnv: Record<string, string | undefined>) =>
			createTunnel({
				provider: "cloudflared",
				port: 5173,
				profile: "first-try",
				dataDir: cfDir,
				env: binaryEnv,
				cloudflared: { mode: "token", hostname: "app.example.com" },
			});

		await expect(tokenRun(env)).rejects.toMatchObject({ code: "E_CLOUDFLARED_TOKEN" });
		await expect(fs.access(profileFilePath(cfDir, "first-try"))).rejects.toThrow();

		// The same for a binary that is not there.
		await expect(tokenRun({ PATH: "/nonexistent" })).rejects.toMatchObject({
			code: "E_CLOUDFLARED_MISSING",
		});
		await expect(fs.access(profileFilePath(cfDir, "first-try"))).rejects.toThrow();

		// The project is still the default tunnel's.
		const handle = await createTunnel({
			port: 5173,
			profile: "first-try",
			dataDir: cfDir,
			env: sandboxEnv,
			keepAlive: false,
		});
		try {
			expect(handle.provider).toBe("opentunnel");
		} finally {
			await handle.close();
		}
	});

	it("does not replace the target or hostname of an existing profile on failed attach", async () => {
		const profile = "existing-cloudflared";
		await mergeRecordFile(cfDir, profile, {
			provider: "cloudflared",
			hostname: "old.example.com",
			lastTarget: "localhost:5173",
			pid: 123,
		});
		const file = profileFilePath(cfDir, profile);
		const before = await fs.readFile(file, "utf8");
		await expect(
			createTunnel({
				provider: "cloudflared",
				port: 8080,
				profile,
				dataDir: cfDir,
				env: sandboxEnv,
				cloudflared: {
					mode: "token",
					hostname: "new.example.com",
					binary: path.join(cfDir, "missing"),
				},
			}),
		).rejects.toMatchObject({ code: "E_CLOUDFLARED_MISSING" });
		expect(await fs.readFile(file, "utf8")).toBe(before);
	});

	it("what the provider stored before a failure stays", async () => {
		// The SDK provisions and saves the identity, and then the attach fails.
		fakeSdk.failConnect = true;

		await expect(
			createTunnel({
				port: 5173,
				profile: "halfway",
				dataDir: cfDir,
				env: sandboxEnv,
				keepAlive: false,
			}),
		).rejects.toMatchObject({ code: "bad_token" });

		// The identity survives: the next run resumes it instead of minting
		// another.
		expect((await readProfileRecord(cfDir, "halfway"))?.hostname).toBe(fakeSdk.hostname);
	});

	it("quick mode writes no profile record and starts no proxy", async () => {
		const { env } = await installFakeCloudflared(cfDir, sandboxEnv);
		const warnings: string[] = [];

		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "one-time",
			dataDir: cfDir,
			env,
			keepAlive: false,
			onWarning: message => {
				warnings.push(message);
			},
		});
		try {
			expect(handle.hostname).toBe("fake-tunnel-1.trycloudflare.com");
			expect(handle.primaryUrl).toBe("https://fake-tunnel-1.trycloudflare.com");
			// No loopback proxy beside the child.
			expect(startForwardProxy).not.toHaveBeenCalled();
			expect(await readProfileRecord(cfDir, "one-time")).toBeUndefined();
			expect(warnings).toEqual([]);
		} finally {
			await handle.close();
		}
	});

	it("a relative cloudflared.binary is looked up in the project (cwd)", async () => {
		// The Node API's project is `cwd`. Resolved against the launch
		// directory instead, the lookup below would find nothing.
		const { env } = await installFakeCloudflared(cfDir, sandboxEnv);
		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "relative-binary",
			dataDir: cfDir,
			env,
			cwd: cfDir,
			keepAlive: false,
			cloudflared: { mode: "quick", binary: "./fake-bin/cloudflared" },
		});
		try {
			expect(handle.primaryUrl).toBe("https://fake-tunnel-1.trycloudflare.com");
		} finally {
			await handle.close();
		}
	});

	it("hostRewrite: false reaches the child: no --http-host-header, no proxy", async () => {
		const { env, stateDir } = await installFakeCloudflared(cfDir, sandboxEnv);

		const handle = await createTunnel({
			provider: "cloudflared",
			port: 4173,
			profile: "own-host",
			dataDir: cfDir,
			env,
			keepAlive: false,
			hostRewrite: false,
		});
		try {
			const { argv } = JSON.parse(
				await fs.readFile(path.join(stateDir, "argv-1.json"), "utf8"),
			) as { argv: string[] };
			expect(argv).toContain("--url");
			expect(argv).not.toContain("--http-host-header");
			expect(startForwardProxy).not.toHaveBeenCalled();
		} finally {
			await handle.close();
		}
	});

	it("token mode with hostRewrite off needs no Host-header warning: the public Host is what was asked for", async () => {
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			TUNNEL_TOKEN: "from-env",
		});
		const warnings: string[] = [];

		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "named-own-host",
			dataDir: cfDir,
			env,
			keepAlive: false,
			hostRewrite: false,
			cloudflared: { mode: "token", hostname: "app.example.com" },
			onWarning: message => {
				warnings.push(message);
			},
		});
		try {
			expect(warnings).toEqual([]);
		} finally {
			await handle.close();
		}
	});

	it("a respawned Quick Tunnel changes the URL under the same handle", async () => {
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			FAKE_CF_EXIT_AFTER: "250",
			FAKE_CF_EXIT_AFTER_LAUNCH: "1",
		});
		const events: string[] = [];
		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "one-time",
			dataDir: cfDir,
			env,
			keepAlive: false,
			onEvent: event => {
				events.push(event.type);
			},
		});
		try {
			await vi.waitFor(() => expect(events).toContain("url-changed"));
			expect(handle.hostname).toBe("fake-tunnel-2.trycloudflare.com");
			expect(handle.primaryUrl).toBe("https://fake-tunnel-2.trycloudflare.com");
		} finally {
			await handle.close();
		}
	});

	it("token mode stores its record, starts no proxy and warns about the Host header", async () => {
		const { env } = await installFakeCloudflared(cfDir, {
			...sandboxEnv,
			TUNNEL_TOKEN: "from-env",
		});
		const warnings: string[] = [];

		const handle = await createTunnel({
			provider: "cloudflared",
			port: 5173,
			profile: "named-app",
			dataDir: cfDir,
			env,
			keepAlive: false,
			cloudflared: {
				mode: "token",
				hostname: "app.example.com",
				protocol: "http2",
				binary: "cloudflared",
			},
			onWarning: message => {
				warnings.push(message);
			},
		});
		try {
			expect(startForwardProxy).not.toHaveBeenCalled();
			expect(handle.primaryUrl).toBe("https://app.example.com");
			expect(warnings.join("\n")).toContain("HTTP Host header override");
			const record = await readProfileRecord(cfDir, "named-app");
			expect(record).toMatchObject({ provider: "cloudflared", hostname: "app.example.com" });
			// The handle names the provider's own teardown bound: SIGTERM's
			// grace plus the kill's. A caller capping its wait on `close()`
			// needs it (the plugin's own cap is shorter than the grace).
			expect(handle.closeTimeoutMs).toBe(
				cloudflaredTimings.termGraceMs + cloudflaredTimings.killGraceMs,
			);
		} finally {
			await handle.close();
		}
	});
});
