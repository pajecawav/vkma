import { describe, expect, it } from "vitest";
import { MAX_QUEUE_TIMEOUT_SEC } from "../constants.ts";
import { parseArgv } from "./args.ts";

describe("parseArgv", () => {
	it("requires an existing hosting version for wait, even when flags come first", () => {
		expect(parseArgv(["--app-id", "42", "wait", "19"]).taskVersion).toBe(19);
		expect(parseArgv(["wait", "0"]).errors[0]).toContain("positive hosting task version");
		expect(parseArgv(["wait"]).errors[0]).toContain("requires a hosting task version");
		expect(parseArgv(["wait", "--help"]).errors).toEqual([]);
	});

	it("defaults to the deploy command", () => {
		const parsed = parseArgv([]);
		expect(parsed.command).toBe("deploy");
		expect(parsed.errors).toEqual([]);
	});

	it("parses subcommands", () => {
		for (const command of ["login", "logout", "config", "init", "completions"] as const) {
			expect(parseArgv([command]).command).toBe(command);
		}
	});

	it("captures the completions shell argument", () => {
		expect(parseArgv(["completions", "fish"]).shell).toBe("fish");
		expect(parseArgv(["completions"]).shell).toBeUndefined();
	});

	it("parses value flags with space and = forms", () => {
		expect(parseArgv(["--env", "dev"]).values.env).toBe("dev");
		expect(parseArgv(["--env=production"]).values.env).toBe("production");
		expect(parseArgv(["--config", "/tmp/x.json"]).values.config).toBe("/tmp/x.json");
		expect(parseArgv(["--test-group", "qa"]).values.testGroup).toBe("qa");
	});

	it("validates --timeout", () => {
		expect(parseArgv(["--timeout", "30"]).values.timeout).toBe(30);
		const bad = parseArgv(["--timeout", "nope"]);
		expect(bad.errors.length).toBe(1);
		expect(bad.errors[0]).toContain("timeout");
		expect(parseArgv(["--timeout", String(MAX_QUEUE_TIMEOUT_SEC)]).errors).toEqual([]);
		expect(parseArgv(["--timeout", String(MAX_QUEUE_TIMEOUT_SEC + 1)]).errors[0]).toContain(
			String(MAX_QUEUE_TIMEOUT_SEC),
		);
	});

	it("parses --proxy with inline and separate values", () => {
		expect(parseArgv(["--proxy", "http://p:1"]).values.proxy).toBe("http://p:1");
		expect(parseArgv(["--proxy=https://p:2"]).values.proxy).toBe("https://p:2");
		expect(parseArgv(["--proxy"]).errors[0]).toContain("requires a value");
	});

	it("validates --timeout with a round-trip (no silent truncation)", () => {
		expect(parseArgv(["--timeout", "1e3"]).errors.length).toBe(1);
		expect(parseArgv(["--timeout", "30s"]).errors.length).toBe(1);
		expect(parseArgv(["--timeout", " 30 "]).values.timeout).toBe(30);
	});

	it("rejects empty values for value flags (--config= is not discovery)", () => {
		expect(parseArgv(["--config="]).errors[0]).toContain("requires a value");
		expect(parseArgv(["--config", ""]).errors[0]).toContain("requires a value");
	});

	it("rejects value flags without a value", () => {
		const parsed = parseArgv(["--env"]);
		expect(parsed.errors[0]).toContain("requires a value");
	});

	it("validates --app-id with a round-trip", () => {
		expect(parseArgv(["--app-id", "42"]).values.appId).toBe(42);
		expect(parseArgv(["--app-id=42"]).values.appId).toBe(42);
		expect(parseArgv(["--app-id", "0"]).errors[0]).toContain("--app-id");
		expect(parseArgv(["--app-id", "1e2"]).errors[0]).toContain("--app-id");
		expect(parseArgv(["--app-id", " 42 "]).values.appId).toBe(42);
	});

	it("parses --endpoints as a deduped platform list", () => {
		expect(parseArgv(["--endpoints", "mobile,web"]).values.endpoints).toEqual([
			"mobile",
			"web",
		]);
		expect(parseArgv(["--endpoints=web,web"]).values.endpoints).toEqual(["web"]);
		expect(parseArgv(["--endpoints", "mobile, desktop"]).errors[0]).toContain("--endpoints");
		expect(parseArgv(["--endpoints", "mobile desktop"]).errors[0]).toContain("--endpoints");
	});

	it("parses --static-path as a plain string", () => {
		expect(parseArgv(["--static-path", "./build"]).values.staticPath).toBe("./build");
	});

	it("parses boolean flags, negations, and shorts", () => {
		const parsed = parseArgv([
			"--dry-run",
			"-v",
			"-q",
			"--json",
			"--no-color",
			"--update-prod",
			"--no-update-dev",
		]);
		expect(parsed.booleans.dryRun).toBe(true);
		expect(parsed.booleans.verbose).toBe(true);
		expect(parsed.booleans.quiet).toBe(true);
		expect(parsed.booleans.json).toBe(true);
		expect(parsed.booleans.noColor).toBe(true);
		expect(parsed.booleans.updateProd).toBe(true);
		expect(parsed.booleans.updateDev).toBe(false);
	});

	it("treats unknown flags and commands as errors", () => {
		expect(parseArgv(["--frobnicate"]).errors[0]).toContain("Unknown flag");
		expect(parseArgv(["explode"]).errors[0]).toContain("Unknown command");
		expect(parseArgv(["deploy", "extra"]).errors[0]).toContain("Unexpected positional");
	});

	it.each(["prod", "dev"])("rejects a value on the %s URL switch", target => {
		const parsed = parseArgv([`--update-${target}=false`]);
		expect(parsed.errors).toEqual([
			`Flag --update-${target} does not take a value; use --update-${target} or --no-update-${target}`,
		]);
		expect(parsed.booleans.updateProd).toBeUndefined();
		expect(parsed.booleans.updateDev).toBeUndefined();
	});

	it("maps -h and -V", () => {
		expect(parseArgv(["-h"]).booleans.help).toBe(true);
		expect(parseArgv(["-V"]).booleans.version).toBe(true);
	});

	it("validates flags against the explicit command regardless of argument order", () => {
		for (const args of [
			["--dry-run", "login"],
			["login", "--dry-run"],
		]) {
			expect(parseArgv(args).errors[0]).toContain("--dry-run is not supported by login");
		}
		expect(parseArgv(["--interactive", "login"]).errors).toEqual([]);
		expect(parseArgv(["--dry-run"]).errors).toEqual([]);
	});

	it("limits --format to init and accepts only known formats", () => {
		expect(parseArgv(["init", "--format=json"]).values.format).toBe("json");
		expect(parseArgv(["--format", "ts", "init"]).values.format).toBe("ts");
		expect(parseArgv(["init", "--format", "yaml"]).errors[0]).toContain("ts or json");
		expect(parseArgv(["login", "--format", "json"]).errors[0]).toContain(
			"only supported by init",
		);
	});
});
