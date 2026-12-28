import type { AgentToolInput, DevframeNodeContext } from "devframe";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ClientInfo, WireEvent } from "../shared/protocol.ts";
import { vkmaDevframe } from "./definition.ts";
import { vkmaMcp } from "./mcp.ts";

interface Registration {
	name: string;
	handler: (input: unknown) => unknown;
	agent?: unknown;
}

function setup() {
	vi.useFakeTimers();
	const tools = new Map<string, AgentToolInput>();
	const registrations = new Map<string, Registration>();
	let meta: object | undefined = {};
	const broadcast = vi.fn(async (_input: unknown) => {});
	const context = {
		agent: { registerTool: (tool: AgentToolInput) => tools.set(tool.id, tool) },
		rpc: {
			register: (registration: Registration) =>
				registrations.set(registration.name, registration),
			getCurrentRpcSession: () => (meta === undefined ? undefined : { meta }),
			broadcast,
		},
	};
	void vkmaDevframe.setup(context as unknown as DevframeNodeContext);
	const call = (name: string, input: unknown = {}) =>
		tools.get(`vkma:mcp-${name}`)!.handler(input);
	const rpc = (name: string, input: unknown) => registrations.get(`vkma:${name}`)!.handler(input);
	const hello = (clientId: string, sessionId = "s") =>
		rpc("hello", {
			clientId,
			sessionId,
			connectedAt: Date.now(),
			lastSeenAt: Date.now(),
			bridge: true,
			platform: "web",
			url: "https://example.com/?access_token=sensitive-fixture#fragment",
			ua: "",
			resumeKey: "a".repeat(64),
		} satisfies ClientInfo & { resumeKey: string });
	const event = {
		id: 1,
		ts: 1,
		direction: "out",
		kind: "send",
		name: "Get",
		payload: { authorization: "sensitive-fixture" },
	} satisfies Omit<WireEvent, "seq" | "runId" | "clientId">;
	const setSession = (session: object | undefined) => {
		meta = session;
	};
	return { tools, registrations, call, rpc, hello, event, broadcast, setSession, context };
}

describe("actual MCP registrations", () => {
	afterEach(() => {
		vi.clearAllTimers();
		vi.useRealTimers();
	});
	it("exposes exactly five flat tools with read/action safety, not mcp-state", () => {
		const { tools, registrations } = setup();
		expect([...tools.keys()].toSorted()).toEqual([
			"vkma:mcp-execute",
			"vkma:mcp-get-request",
			"vkma:mcp-list-clients",
			"vkma:mcp-query-events",
			"vkma:mcp-wait-for-events",
		]);
		expect(registrations.has("vkma:mcp-state")).toBe(false);
		expect([...registrations.values()].some(r => r.agent)).toBe(false);
		for (const tool of tools.values()) {
			expect(tool.safety).toBe(tool.id.endsWith("execute") ? "action" : "read");
			expect(tool.inputSchema).toMatchObject({ type: "object", additionalProperties: false });
			expect(JSON.stringify(tool.inputSchema)).not.toContain("arg0");
		}
	});
	it("enforces runtime validation on every plain tool", async () => {
		const { call } = setup();
		for (const [tool, input] of [
			["list-clients", { extra: true }],
			["query-events", { clientId: "a", limit: -1 }],
			["get-request", { clientId: "a", requestSeq: "1" }],
			["wait-for-events", { clientId: "a" }],
		] as const) {
			expect(() => call(tool, input)).toThrow();
		}
		for (const input of [
			{ arg0: { clientId: "a", name: "Get" } },
			{ clientId: "a", name: "Get", params: [] },
			{ clientId: "", name: "Get" },
			{ clientId: "a", name: "Get", unexpected: true },
		]) {
			await expect(call("execute", input)).rejects.toThrow();
		}
	});
	it("routes the scoped reads, waits and executes through the same boundary", async () => {
		const { call, rpc, hello, event, broadcast, setSession } = setup();
		hello("a");
		hello("b");
		rpc("events", { clientId: "a", events: [event] });
		rpc("events", { clientId: "b", events: [event] });
		setSession({});
		expect(() => rpc("state", {})).toThrow("Panel has not subscribed");
		expect(rpc("subscribe", { clientId: "a" })).toMatchObject({
			clients: [{ clientId: "a" }],
			events: [{ clientId: "a" }],
		});
		expect(() => rpc("subscribe", { clientId: null })).toThrow("Invalid panel subscription");
		expect(call("list-clients")).toMatchObject({ clients: [{ clientId: "a" }] });
		expect(JSON.stringify(call("list-clients"))).not.toContain("sensitive-fixture");
		expect(call("query-events", { clientId: "b" })).toEqual({ status: "forbidden" });
		expect(call("get-request", { clientId: "b", requestSeq: 2 })).toEqual({
			status: "forbidden",
		});
		expect(
			await call("wait-for-events", {
				clientId: "b",
				runId: "r",
				sessionId: "s",
				afterSeq: 0,
			}),
		).toEqual({ status: "forbidden" });
		const before = broadcast.mock.calls.length;
		expect(await call("execute", { clientId: "b", name: "Get" })).toEqual({
			status: "forbidden",
			clientId: "b",
		});
		expect(broadcast.mock.calls).toHaveLength(before);
	});
	it("keeps live resources scoped and omits payloads even from paired requests", async () => {
		const { tools, context, rpc, hello, event, setSession } = setup();
		hello("a");
		hello("b");
		rpc("events", {
			clientId: "a",
			events: [event, { ...event, id: 2, kind: "response", reqId: 1 }],
		});
		setSession({});
		rpc("subscribe", { clientId: "a" });
		const options = vkmaMcp(true);
		if (typeof options !== "object") {
			throw new Error("Missing MCP route");
		}
		const ctx = {
			...context,
			agent: { invoke: (id: string, args: unknown) => tools.get(id)!.handler(args) },
		} as unknown as DevframeNodeContext;
		const read = async (name: string, params: Record<string, string>) => {
			const resource = options.resourceTemplates!.find(r => r.name === name)!;
			const { text } = await resource.read(params, "", ctx);
			expect(text).not.toContain("sensitive-fixture");
			expect(text).not.toContain('"payload"');
			return JSON.parse(text!) as unknown;
		};
		expect(await read("clients", {})).toMatchObject({ clients: [{ clientId: "a" }] });
		expect(await read("client-events", { clientId: "a" })).toMatchObject({
			events: [{ seq: 1 }, { seq: 2 }],
		});
		expect(await read("client-request", { clientId: "a", requestSeq: "1" })).toMatchObject({
			status: "answered",
		});
		expect(await read("client-events", { clientId: "b" })).toEqual({ status: "forbidden" });
		expect(await read("client-request", { clientId: "b", requestSeq: "1" })).toEqual({
			status: "forbidden",
		});
	});
	it("executes once, settles the real result and redacts without retrying", async () => {
		const { call, rpc, hello, broadcast, setSession } = setup();
		const collector = {};
		const other = {};
		setSession(collector);
		hello("a");
		setSession(undefined);
		expect(await call("execute", { clientId: "missing", name: "Get" })).toEqual({
			status: "no-client",
			clientId: "missing",
		});
		const before = broadcast.mock.calls.length;
		expect(
			await rpc("execute", { clientId: "a", name: "Get", sessionId: "stale" }),
		).toMatchObject({ status: "no-client" });
		expect(broadcast.mock.calls).toHaveLength(before);
		const pending = call("execute", { clientId: "a", name: "Get", params: {} });
		expect(broadcast.mock.calls).toHaveLength(before + 1);
		const sent = broadcast.mock.calls.at(-1)![0] as {
			args: [{ execId: number }];
			filter: (client: { $meta: object }) => boolean;
		};
		expect(sent.filter({ $meta: collector })).toBe(true);
		expect(sent.filter({ $meta: other })).toBe(false);
		setSession(other);
		rpc("exec-result", { execId: sent.args[0].execId, clientId: "a", ok: false });
		setSession(collector);
		rpc("exec-result", {
			execId: sent.args[0].execId,
			clientId: "a",
			ok: true,
			payload: { access_token: "sensitive-fixture" },
		});
		expect(await pending).toEqual({ status: "ok", payload: { access_token: "[redacted]" } });
		setSession(undefined);
		const timeout = call("execute", { clientId: "a", name: "Get" });
		await vi.advanceTimersByTimeAsync(60_000);
		expect(await timeout).toEqual({ status: "timeout" });
		expect(
			broadcast.mock.calls.filter(
				([input]) => (input as { method: string }).method === "vkma:client-execute",
			),
		).toHaveLength(2);
	});
});
