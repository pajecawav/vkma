// @vitest-environment happy-dom
import type { ClientInfo, WireEvent } from "@vkma.dev/protocol";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_IGNORED_SETTINGS } from "../lib/ignored-events.ts";
import { Timeline } from "./Timeline.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mounted: Array<{ root: ReturnType<typeof createRoot>; node: HTMLDivElement }> = [];

/** The hand-rolled probe convention (no @testing-library in this repo). */
async function mount(
	ui: ReactNode,
): Promise<{ node: HTMLDivElement; render: (next: ReactNode) => Promise<void> }> {
	const node = document.createElement("div");
	document.body.append(node);
	const root = createRoot(node);
	mounted.push({ root, node });
	await act(async () => {
		root.render(ui);
	});
	return {
		node,
		render: async next => {
			await act(async () => {
				root.render(next);
			});
		},
	};
}

afterEach(() => {
	for (const { root, node } of mounted.splice(0)) {
		act(() => root.unmount());
		node.remove();
	}
});

const client: ClientInfo = {
	clientId: "c-1",
	sessionId: "s-1",
	connectedAt: 0,
	lastSeenAt: 0,
	ua: "Mozilla/5.0",
	url: "http://localhost:5173/",
	platform: "desktop-web",
	bridge: true,
};

const event = (seq: number): WireEvent => ({
	id: seq,
	ts: seq,
	clientId: "c-1",
	direction: "in",
	kind: "event",
	name: `VKWebAppEvent${seq}`,
	seq,
	runId: "run-1",
});

const eventsUntil = (last: number) => Array.from({ length: last }, (_, i) => event(i + 1));

const pauseButton = (node: HTMLElement) =>
	node.querySelector<HTMLButtonElement>('button[aria-label="Pause live tail"]');

const resumeButton = (node: HTMLElement) =>
	node.querySelector<HTMLButtonElement>('button[aria-label^="Resume live tail"]');

describe("Timeline initiator", () => {
	const request = { ...event(1), kind: "send", direction: "out" } as const;
	const runtime = {
		file: "/node_modules/.vite/deps/vue.js",
		name: "dispatch",
		line: 42,
		column: 8,
	};
	const source = { file: "src/App.vue", name: "invite", line: 12, column: 5 };
	const click = async (node: HTMLElement, label: string) => {
		const button = [...node.querySelectorAll("button")].find(
			item => item.textContent === label,
		);
		await act(async () => button!.click());
	};

	it("shows the Vue source once and lets users restore ignored frames in stack order", async () => {
		const initiator = [runtime, source, { ...runtime, file: "vendor.js", ignored: true }];
		const { node } = await mount(
			<Timeline clients={[client]} events={[{ ...request, initiator }]} />,
		);
		await act(async () => node.querySelector<HTMLButtonElement>("[data-seq] button")!.click());
		expect(node.textContent).toContain("App.vue:12:5");
		expect(node.textContent).not.toContain("vue.js");
		await click(node, "Initiator");
		expect(node.textContent?.match(/App\.vue:12:5/g)).toHaveLength(1);
		expect(node.textContent).not.toContain("dispatch");
		await click(node, "Show 2 ignored frames");
		expect(node.textContent).toMatch(/vue\.js.*App\.vue.*vendor\.js/);
		await click(node, "Hide 2 ignored frames");
		expect(node.textContent).not.toContain("dispatch");
	});

	it("keeps a dependency-only trace accessible without naming the renderer as initiator", async () => {
		const { node } = await mount(
			<Timeline clients={[client]} events={[{ ...request, initiator: [runtime] }]} />,
		);
		await act(async () => node.querySelector<HTMLButtonElement>("[data-seq] button")!.click());
		expect(node.textContent).not.toContain("Initiator");
		await click(node, "Dependency stack (1)");
		expect(node.textContent).toContain("vue.js:42:8");
	});
});

describe("Timeline pause", () => {
	it("shows the buffered count on the pause button, not in a button of its own", async () => {
		const timeline = (events: WireEvent[]) => <Timeline events={events} clients={[client]} />;
		const { node, render } = await mount(timeline(eventsUntil(2)));

		await act(async () => {
			pauseButton(node)?.click();
		});
		await render(timeline(eventsUntil(6)));

		const resume = resumeButton(node);
		expect(resume?.getAttribute("aria-label")).toBe("Resume live tail — 4 new events buffered");
		expect(resume?.textContent).toBe("4");
		// The view stayed frozen at the pause point.
		expect(node.querySelectorAll("[data-seq]")).toHaveLength(2);
		expect(
			[...node.querySelectorAll("button")].some(button =>
				/new — resume/.test(button.textContent ?? ""),
			),
		).toBe(false);

		await act(async () => {
			resume?.click();
		});
		expect(resumeButton(node)).toBeNull();
		expect(pauseButton(node)).not.toBeNull();
		expect(node.querySelectorAll("[data-seq]")).toHaveLength(6);
	});

	it("names a plain resume while nothing is buffered", async () => {
		const { node } = await mount(<Timeline events={eventsUntil(2)} clients={[client]} />);
		await act(async () => {
			pauseButton(node)?.click();
		});
		expect(resumeButton(node)?.getAttribute("aria-label")).toBe("Resume live tail");
		expect(resumeButton(node)?.textContent).toBe("");
	});
});

it("copies the filtered, paused ledger with complete pairs and no hidden rows or credentials", async () => {
	const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
	Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
	const timeline = (events: WireEvent[]) => (
		<Timeline
			events={events}
			clients={[client]}
			ignoredEvents={{
				settings: DEFAULT_IGNORED_SETTINGS,
				onChange: vi.fn(),
				suggestions: [],
			}}
		/>
	);
	const send = {
		...event(1),
		kind: "send",
		direction: "out",
		name: "VKWebAppStorageGet",
	} as const;
	const secret = { key: "access_token", value: "private" };
	const rows: WireEvent[] = [
		{ ...send, payload: { keys: ["access_token"] } },
		{ ...event(2), name: "VKWebAppUpdateConfig" },
		{
			...event(3),
			kind: "response",
			name: "VKWebAppStorageGetResult",
			reqId: 1,
			ok: true,
			payload: { keys: [secret] },
		},
		{ ...event(4), kind: "send", name: "Other" },
		{ ...event(5), name: "VKWebAppStorageGet" },
		{
			...send,
			id: 6,
			seq: 6,
			payload: { sign: "private", url: "https://app.test/?sid=private" },
		},
	];
	const { node, render } = await mount(timeline(rows));
	const copy = node.querySelector<HTMLButtonElement>('[aria-label="Copy filtered log as JSON"]')!;
	const field = node.querySelector("input")!;
	await act(async () => {
		pauseButton(node)!.click();
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(
			field,
			"StorageGet$|UpdateConfig",
		);
		field.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await render(timeline([...rows, { ...event(7), kind: "response", reqId: 6, ok: false }]));
	await act(async () => copy.click());
	const text = writeText.mock.calls[0]![0];
	expect(text).not.toContain("private");
	expect(JSON.parse(text)).toMatchObject([
		{ seq: 6, method: send.name, params: { sign: "[redacted]" } },
		{ seq: 5, kind: "event" },
		{
			seq: 1,
			clientId: client.clientId,
			ts: 1,
			response: { keys: [{ value: "[redacted]" }] },
			durationMs: 2,
			ok: true,
		},
	]);
	expect(JSON.parse(text)[0]).not.toHaveProperty("ok");
	expect(secret.value).toBe("private");
	expect(copy.querySelector(".lucide-check")).not.toBeNull();
	const requests = [...node.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
		tab => tab.textContent === "Requests",
	)!;
	await act(async () => requests.click());
	await act(async () => copy.click());
	expect(JSON.parse(writeText.mock.calls[1]![0])).toMatchObject([{ seq: 6 }, { seq: 1 }]);
	await act(async () =>
		node.querySelector<HTMLButtonElement>('[aria-label="Clear timeline"]')!.click(),
	);
	expect(copy.disabled).toBe(true);
});

it("finds redacted request and response content as a pair and distinguishes errors from unanswered sends", async () => {
	const send = {
		...event(1),
		kind: "send",
		direction: "out",
		name: "VKWebAppCallAPIMethod",
	} as const;
	const rows: WireEvent[] = [
		{
			...send,
			payload: {
				method: "users.get",
				params: { user_ids: "8234", access_token: "wire-secret" },
			},
		},
		{
			...event(2),
			name: "Failed",
			kind: "response",
			reqId: 1,
			ok: false,
			payload: {
				error_data: { reason: "No access [42]", url: "https://app.test/?sign=wire-secret" },
			},
		},
		{
			...send,
			id: 3,
			seq: 3,
			payload: { use_local: true, method: "users.getInfo", params: {} },
		},
		{
			...event(4),
			name: "OKWebAppCallAPIMethod",
			kind: "send",
			direction: "out",
			payload: { method: "photos.getPhotos" },
		},
		{ ...event(5), payload: { keys: [{ key: "access_token", value: "wire-secret" }] } },
		{ ...event(6), kind: "response", reqId: 0, ok: true },
	];
	const { node, render } = await mount(<Timeline clients={[client]} events={rows} />);
	const visible = () =>
		[...node.querySelectorAll("[data-seq]")].map(el => el.getAttribute("data-seq"));
	const field = node.querySelector("input")!;
	async function search(text: string) {
		await act(async () => {
			Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
				field,
				text,
			);
			field.dispatchEvent(new Event("input", { bubbles: true }));
		});
	}
	expect(node.textContent).toContain("VK API · users.get");
	expect(node.textContent).toContain("OK API · users.getInfo");
	expect(node.textContent).toContain("OK API · photos.getPhotos");
	expect(node.textContent).not.toContain("wire-secret");
	for (const term of ["8234", "NO ACCESS [42]", "error_data", "^users\\.get$", "^Failed$"]) {
		await search(term);
		expect(visible()).toEqual(["1", "2"]);
	}
	await search("wire-secret");
	expect(visible()).toEqual([]);
	await search("VKWebAppCallAPIMethod");
	expect(visible()).toEqual(["3", "1", "2"]);
	await act(async () => node.querySelector<HTMLButtonElement>('[aria-label="Errors"]')!.click());
	expect(visible()).toEqual(["1", "2"]);
	await search("");
	await act(async () =>
		node.querySelector<HTMLButtonElement>('[aria-label="Unanswered requests"]')!.click(),
	);
	expect(visible()).toEqual(["4", "3"]);
	await render(
		<Timeline
			clients={[client]}
			events={[...rows, { ...event(7), kind: "response", reqId: 3, ok: true }]}
		/>,
	);
	expect(visible()).toEqual(["4"]);
});

it("compares the two clients across filters without retaining reset sessions or exposing credentials", async () => {
	const clients = [
		{ ...client, platform: "android" },
		{ ...client, clientId: "c-2", platform: "ios" },
	];
	const rows = clients.flatMap(({ clientId }, i): WireEvent[] => [
		{
			...event(2 * i + 1),
			clientId,
			id: 1,
			kind: "send",
			direction: "out",
			name: "VKWebAppCallAPIMethod",
			payload: { method: "users.get", params: {} },
		},
		{
			...event(2 * i + 2),
			clientId,
			id: 2,
			kind: "response",
			reqId: 1,
			name: "Result",
			payload: {
				request_id: `wire-${i}`,
				response: [{ name: "Same", city: i ? "Kazan" : "Moscow" }],
				access_token: `credential-${i}`,
				keys: [{ key: "access_token", value: `storage-secret-${i}` }],
			},
		},
	]);
	const view = (events: WireEvent[]) => <Timeline clients={clients} events={events} />;
	const { node, render } = await mount(view(rows));
	const panel = () => node.querySelector<HTMLElement>('[aria-label="Response comparison"]');
	async function pick(seq: number) {
		const row = node.querySelector(`[data-seq="${seq}"]`)!;
		await act(async () => row.querySelector<HTMLButtonElement>("button")!.click());
		await act(async () =>
			[...row.querySelectorAll("button")]
				.find(b => b.textContent?.startsWith("Compare"))!
				.click(),
		);
	}
	await pick(2);
	expect(panel()!.textContent).toContain("Android");
	const search = node.querySelector("input")!;
	await act(async () => {
		Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
			search,
			"Kazan",
		);
		search.dispatchEvent(new Event("input", { bubbles: true }));
	});
	expect(node.querySelector('[data-seq="2"]')).toBeNull();
	await pick(4);
	const comparison = panel()!;
	expect(comparison.textContent).toContain("VK API · users.get");
	expect(comparison.textContent).toContain("iOS");
	expect(comparison.querySelectorAll("tbody tr")).toHaveLength(1);
	expect([...comparison.querySelectorAll("tbody tr > *")].map(cell => cell.textContent)).toEqual([
		"$.response[0].city",
		'"Moscow"',
		'"Kazan"',
	]);
	await act(async () => comparison.querySelector("input")!.click());
	expect(comparison.textContent).toContain("Same");
	expect(comparison.textContent).not.toMatch(/wire-|credential-|storage-secret-/);
	await render(view([{ ...rows[1]!, runId: "other" }, rows[3]!]));
	expect(panel()).toBeNull();
});

describe("Timeline filter chrome", () => {
	const chrome = (clients: ClientInfo[]) => (
		<Timeline events={eventsUntil(3)} clients={clients} />
	);

	/** Both copies are in the DOM; the container queries pick one. */
	const rows = (node: HTMLElement) =>
		[...(node.querySelector("section")?.children ?? [])].slice(0, 2);

	it("keeps the search at its full width in the single row", async () => {
		const { node } = await mount(chrome([client]));
		const search = rows(node)[0]?.querySelector<HTMLInputElement>(
			'input[aria-label="Search names, parameters and responses"]',
		);
		expect(search?.className).toContain("min-w-40");
		expect(search?.className).not.toContain("min-w-24");
		expect(search?.placeholder).toBe("Search events…");
	});

	it("switches to one row only where it fits, later with the client filter", async () => {
		const one = rows((await mount(chrome([client]))).node);
		expect(one[0]?.className).toContain("@2xl:flex");
		expect(one[1]?.className).toContain("@2xl:hidden");

		const two = rows((await mount(chrome([client, { ...client, clientId: "c-2" }]))).node);
		expect(two[0]?.className).toContain("@4xl:flex");
		expect(two[1]?.className).toContain("@4xl:hidden");
	});
});
