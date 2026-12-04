import { expect, test, vi } from "vitest";
import { getDevframeInstance } from "./instance.ts";

const { init } = vi.hoisted(() => ({
	init: vi.fn((_definition: unknown, _options: unknown) => ({
		close: vi.fn(async () => {}),
		context: Promise.resolve({}),
		ready: Promise.resolve(),
	})),
}));

vi.mock("devframe/initiate", () => ({ initDevframe: init }));

test("reuses unchanged settings and retires the instance when access policy changes", async () => {
	const root = "/test/rsbuild";
	const base = "/__vkma/";
	const origins = ["https://dev.example.test"];
	const first = await getDevframeInstance(root, base, {
		allowedOrigins: origins,
		mcp: { authorization: "test-token" },
	});

	expect(
		await getDevframeInstance(root, base, {
			allowedOrigins: [...origins],
			mcp: { authorization: "test-token" },
		}),
	).toBe(first);
	expect(first.close).not.toHaveBeenCalled();

	const next = await getDevframeInstance(root, base, {
		allowedOrigins: [],
		mcp: false,
	});
	expect(next).not.toBe(first);
	expect(first.close).toHaveBeenCalledOnce();
	expect(init).toHaveBeenLastCalledWith(
		expect.anything(),
		expect.objectContaining({
			allowedOrigins: [],
			mcp: false,
		}),
	);
});

test("projects that share a mount path keep separate instances", async () => {
	const settings = { allowedOrigins: false, mcp: false } as const;
	const first = await getDevframeInstance("/test/first", "/__vkma/", settings);
	const second = await getDevframeInstance("/test/second", "/__vkma/", settings);
	expect(second).not.toBe(first);
	expect(first.close).not.toHaveBeenCalled();
});
