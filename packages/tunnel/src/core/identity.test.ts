import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
	listProfileRecords,
	mergeRecordFile,
	profileFilePath,
	readProfileRecord,
	listRecordProfiles,
	removeAllProfileRecords,
	removeProfileRecord,
	tunnelDataDir,
} from "./identity.ts";

let dataDir: string;

beforeAll(async () => {
	dataDir = await fs.mkdtemp(path.join(import.meta.dirname, ".identity-test-"));
});

afterAll(async () => {
	await fs.rm(dataDir, { recursive: true, force: true });
});

describe("tunnelDataDir", () => {
	it("resolves XDG_DATA_HOME", () => {
		expect(tunnelDataDir({ XDG_DATA_HOME: "/xdg" })).toBe(path.join("/xdg", "vkma", "tunnel"));
	});

	it("falls back to $HOME/.local/share", () => {
		expect(tunnelDataDir({ HOME: "/home/u" })).toBe(
			path.join("/home/u", ".local", "share", "vkma", "tunnel"),
		);
	});

	it("prefers the explicit override", () => {
		expect(tunnelDataDir({ XDG_DATA_HOME: "/xdg" }, "/tmp/custom")).toBe("/tmp/custom");
	});
});

describe("record files", () => {
	it("merge creates and preserves fields across merges", async () => {
		await mergeRecordFile(dataDir, "app", {
			hostname: "abc.opentunnel.xyz",
			createdAt: "2026-01-01T00:00:00.000Z",
		});
		await mergeRecordFile(dataDir, "app", { lastTarget: "127.0.0.1:5173", lastRoute: "app" });

		const record = await readProfileRecord(dataDir, "app");
		expect(record).toEqual({
			profile: "app",
			hostname: "abc.opentunnel.xyz",
			lastTarget: "127.0.0.1:5173",
			lastRoute: "app",
			createdAt: "2026-01-01T00:00:00.000Z",
		});
	});

	it("writes records with 0600 permissions", async () => {
		const stats = await fs.stat(profileFilePath(dataDir, "app"));
		expect(stats.mode & 0o777).toBe(0o600);
	});

	it("preserves independently updated fields from concurrent writers", async () => {
		await mergeRecordFile(dataDir, "concurrent", { hostname: "app.example.com" });
		await Promise.all([
			mergeRecordFile(dataDir, "concurrent", { pid: 123 }),
			mergeRecordFile(dataDir, "concurrent", { lastRoute: "mobile" }),
		]);
		expect(await readProfileRecord(dataDir, "concurrent")).toMatchObject({
			hostname: "app.example.com",
			pid: 123,
			lastRoute: "mobile",
		});
	});

	it("recovers a profile locked by a terminated process", async () => {
		const profile = "abandoned";
		const file = profileFilePath(dataDir, profile);
		const moduleUrl = new URL("./profile-lock.ts", import.meta.url);
		await promisify(execFile)(process.execPath, [
			"--input-type=module",
			"-e",
			`import { withProfileLock } from ${JSON.stringify(moduleUrl.href)};
			await withProfileLock(process.argv[1], () => process.exit(0));`,
			file,
		]);
		expect(await fs.readdir(`${file}.lock`)).toHaveLength(1);
		await mergeRecordFile(dataDir, profile, { hostname: "app.example.com" });
		expect(await readProfileRecord(dataDir, profile)).toMatchObject({
			hostname: "app.example.com",
		});
	});

	it("does not let a previous provider save resurrect or replace a reset profile", async () => {
		const profile = "reset-reservation";
		const stale = { hostname: "old.example.com" };
		await mergeRecordFile(dataDir, profile, { ...stale, recordId: "old" });
		await removeProfileRecord(dataDir, profile);
		await expect(mergeRecordFile(dataDir, profile, stale, "old")).rejects.toMatchObject({
			code: "E_PROFILE_RESET",
		});
		expect(await readProfileRecord(dataDir, profile)).toBeUndefined();
		await mergeRecordFile(dataDir, profile, { recordId: "new", hostname: "new.example.com" });
		await expect(mergeRecordFile(dataDir, profile, stale, "old")).rejects.toMatchObject({
			code: "E_PROFILE_RESET",
		});
		expect(await readProfileRecord(dataDir, profile)).toMatchObject({
			hostname: "new.example.com",
		});
	});

	it("reads undefined for unknown profiles", async () => {
		expect(await readProfileRecord(dataDir, "missing")).toBeUndefined();
	});

	it.each(["{", "null", "[]"])("preserves a profile that contains %s", async contents => {
		const profile = "invalid-record";
		const file = profileFilePath(dataDir, profile);
		await fs.writeFile(file, contents);
		try {
			await expect(readProfileRecord(dataDir, profile)).rejects.toMatchObject({
				code: "E_PROFILE_READ",
				message: expect.stringContaining(file),
			});
			await expect(mergeRecordFile(dataDir, profile, { pid: 123 })).rejects.toMatchObject({
				code: "E_PROFILE_READ",
			});
			expect(await fs.readFile(file, "utf8")).toBe(contents);
			expect(await listProfileRecords(dataDir)).not.toContainEqual(
				expect.objectContaining({ profile }),
			);
		} finally {
			await removeProfileRecord(dataDir, profile);
		}
	});

	it("reports a profile read failure instead of treating it as missing", async () => {
		const profile = "not-a-file";
		const file = profileFilePath(dataDir, profile);
		await fs.mkdir(file);
		try {
			await expect(mergeRecordFile(dataDir, profile, { pid: 123 })).rejects.toMatchObject({
				code: "E_PROFILE_READ",
				message: expect.stringContaining(file),
			});
			expect((await fs.stat(file)).isDirectory()).toBe(true);
		} finally {
			await fs.rmdir(file);
		}
	});

	it("skips records without a hostname", async () => {
		await mergeRecordFile(dataDir, "broken", { lastTarget: "127.0.0.1:1" });
		expect(await readProfileRecord(dataDir, "broken")).toBeUndefined();
	});

	it("lists records sorted by profile", async () => {
		await mergeRecordFile(dataDir, "zeta", { hostname: "z.opentunnel.xyz" });
		await mergeRecordFile(dataDir, "alpha", { hostname: "a.opentunnel.xyz" });
		const records = await listProfileRecords(dataDir);
		const names = records.map(record => record.profile);
		expect(names).toContain("alpha");
		expect(names).toContain("zeta");
		expect(names.indexOf("alpha")).toBeLessThan(names.indexOf("zeta"));
	});

	it("removes a single profile and everything", async () => {
		expect(await removeProfileRecord(dataDir, "zeta")).toBe(true);
		expect(await removeProfileRecord(dataDir, "zeta")).toBe(false);
		const removed = await removeAllProfileRecords(dataDir);
		expect(removed.length).toBeGreaterThan(0);
		expect(await listProfileRecords(dataDir)).toEqual([]);
	});

	it("--all removal also drops the records `list` cannot show", async () => {
		// A first run that never minted a hostname leaves exactly this.
		await mergeRecordFile(dataDir, "half", {
			provider: "opentunnel",
			lastTarget: "127.0.0.1:1",
		});
		expect(await listProfileRecords(dataDir)).toEqual([]);
		expect(await listRecordProfiles(dataDir)).toEqual(["half"]);

		expect(await removeAllProfileRecords(dataDir)).toEqual(["half"]);
		expect(await listRecordProfiles(dataDir)).toEqual([]);
		expect(await fs.readdir(dataDir)).toEqual([]);
	});

	it("returns [] for a missing directory", async () => {
		expect(await listProfileRecords(path.join(dataDir, "nope"))).toEqual([]);
	});
});
