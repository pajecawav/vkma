// @vitest-environment happy-dom
import type { ClientStatus, ExecResult, WireEvent } from "@vkma.dev/protocol";
import { act } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_PARAMS, parseExecuteDraft, type ExecuteDraft } from "../lib/execute-draft.ts";
import { UiProvider } from "../provider.tsx";
import { Execute, useRequestReplay } from "./Execute.tsx";
import { Timeline } from "./Timeline.tsx";
import { TopBar } from "./TopBar.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const PAGE = "https://app.example.com/web/?vk_app_id=1";
const STUB = { user_id: 0 };
const STUB_TEXT = JSON.stringify(STUB, null, 2);

function client(overrides: Partial<ClientStatus> = {}): ClientStatus {
	return {
		clientId: "c-1",
		sessionId: "s-1",
		connectedAt: 0,
		lastSeenAt: 0,
		ua: "Mozilla/5.0",
		url: PAGE,
		platform: "desktop-web",
		bridge: true,
		online: true,
		...overrides,
	};
}

const execute = vi.fn<(...args: unknown[]) => Promise<ExecResult>>(async () => ({
	status: "ok",
	payload: null,
}));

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

const paramsField = (node: HTMLElement): HTMLTextAreaElement | null =>
	node.querySelector<HTMLTextAreaElement>("textarea");

const eventField = (node: HTMLElement): HTMLInputElement | null =>
	node.querySelector<HTMLInputElement>("#execute-event");

const action = (node: HTMLElement, id: string) =>
	node.querySelector<HTMLButtonElement>(`button[data-testid="${id}"]`);
const sendButton = (node: HTMLElement) => action(node, "send");
const click = async (node: HTMLElement, id: string) => {
	await act(async () => action(node, id)!.click());
};

/** Types as a keystroke does: through the prototype's setter, so React's
 * value tracker sees a change, then the event it listens for. */
async function typeInto(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
	const prototype =
		field instanceof HTMLTextAreaElement
			? HTMLTextAreaElement.prototype
			: HTMLInputElement.prototype;
	await act(async () => {
		Object.getOwnPropertyDescriptor(prototype, "value")?.set?.call(field, value);
		field.dispatchEvent(new Event("input", { bubbles: true }));
	});
}

beforeEach(() => {
	execute.mockClear();
});

afterEach(() => {
	for (const { root, node } of mounted.splice(0)) {
		act(() => root.unmount());
		node.remove();
	}
});

it("switches the live panel without losing filters or a draft and remembers the choice", async () => {
	const panel = (
		<UiProvider>
			<TopBar status="connected" onReconnect={() => {}} />
			<Timeline clients={[client()]} events={[]} />
			<Execute clients={[client()]} events={[]} execute={execute} />
		</UiProvider>
	);
	const { node, render } = await mount(panel);
	try {
		expect(document.documentElement.lang).toBe("ru");
		expect(sendButton(node)?.textContent).toBe("Отправить");
		await typeInto(eventField(node)!, "VKWebAppInit");
		await typeInto(paramsField(node)!, '{"name":"Запрос"}');
		await click(node, "filter-requests");
		await click(node, "language-switch");
		expect(document.documentElement.lang).toBe("en");
		expect(sendButton(node)?.textContent).toBe("Send");
		expect(action(node, "filter-requests")?.getAttribute("aria-selected")).toBe("true");
		expect(action(node, "filter-requests")?.textContent).toBe("Requests");
		expect(eventField(node)?.value).toBe("VKWebAppInit");
		expect(paramsField(node)?.value).toBe('{"name":"Запрос"}');
		await render(null);
		await render(panel);
		expect(sendButton(node)?.textContent).toBe("Send");
		await click(node, "language-switch");
		expect(document.documentElement.lang).toBe("ru");
	} finally {
		localStorage.clear();
	}
});

describe("Edit & Resend", () => {
	const source = client({ appId: "42" });
	const other = client({ clientId: "c-2", sessionId: "s-2" });
	const select = vi.fn();
	const save = vi.fn();
	function Panel({ clients, event }: { clients: ClientStatus[]; event: Partial<WireEvent> }) {
		const replay = useRequestReplay(select);
		const events: WireEvent[] = [
			{
				id: 1,
				seq: 1,
				ts: 0,
				clientId: "c-1",
				runId: "run",
				kind: "send",
				direction: "out",
				name: "VKWebAppGetUserInfo",
				payload: { user_id: 1, request_id: "wire" },
				...event,
			},
		];
		return (
			<>
				<Timeline clients={clients} events={events} onEdit={replay.edit} />
				<Execute
					ref={replay.editor}
					clients={clients}
					events={events}
					execute={execute}
					draft={parseExecuteDraft({ v: 1, name: "Unrelated" })}
					onDraftChange={save}
				/>
			</>
		);
	}
	async function open(event: Partial<WireEvent>) {
		const view = await mount(<Panel clients={[source, other]} event={event} />);
		await act(async () =>
			view.node.querySelector<HTMLButtonElement>("[data-seq] > button")!.click(),
		);
		await click(view.node, "edit-resend");
		expect(select).toHaveBeenCalledWith("execute");
		expect(execute).not.toHaveBeenCalled();
		return view;
	}
	it("sends only on demand to the source session, leaving the normal draft intact", async () => {
		const { node, render } = await open({});
		expect(JSON.parse(paramsField(node)!.value)).toEqual({ user_id: 1 });
		await typeInto(paramsField(node)!, '{"user_id":2}');
		await click(node, "send");
		expect(execute).toHaveBeenCalledWith("c-1", "VKWebAppGetUserInfo", { user_id: 2 }, "s-1");
		await render(<Panel clients={[other]} event={{}} />);
		expect(sendButton(node)!.disabled).toBe(true);
		await render(<Panel clients={[client({ sessionId: "new" }), other]} event={{}} />);
		expect(sendButton(node)!.disabled).toBe(true);
		await click(node, "back-to-draft");
		expect(eventField(node)!.value).toBe("Unrelated");
		expect(save).not.toHaveBeenCalled();
	});
	it("replaces a captured OK credential and waits for the panel's own token", async () => {
		const { node } = await open({
			name: "VKWebAppCallAPIMethod",
			payload: {
				use_local: true,
				method: "users.getCurrentUser",
				params: { access_token: "from-wire" },
			},
		});
		expect(JSON.parse(paramsField(node)!.value).params).toEqual({
			access_token: "{{local_access_token}}",
		});
		expect(sendButton(node)!.disabled).toBe(true);
		execute.mockResolvedValueOnce({ status: "ok", payload: { local_access_token: "fresh" } });
		await click(node, "token-menu");
		await click(document.body, "get-ok-token");
		await click(node, "send");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppCallAPIMethod",
			{
				use_local: true,
				method: "users.getCurrentUser",
				params: { access_token: "fresh" },
			},
			"s-1",
		);
	});
});

describe("Execute draft", () => {
	it("shows and copies a direct auth response only for the requesting page", async () => {
		const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
		Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
		const view = (sessionId: string) => (
			<Execute clients={[client({ sessionId, appId: "42" })]} events={[]} execute={execute} />
		);
		const { node, render } = await mount(view("s-1"));
		await typeInto(eventField(node)!, "VKWebAppGetAuthToken");
		await typeInto(paramsField(node)!, '{"app_id":42,"scope":"","append_local":true}');
		const payload = {
			access_token: "vk-value",
			local_access_token: "ok-value",
			secret: "hidden",
		};
		execute.mockResolvedValueOnce({ status: "ok", payload });
		await click(node, "send");
		expect(node.textContent).toContain("vk-value");
		expect(node.textContent).toContain("ok-value");
		expect(node.textContent).not.toContain("hidden");
		expect(paramsField(node)?.value).not.toContain("ok-value");
		for (const label of ["Скопировать токен", "Скопировать токен ОК"]) {
			await act(async () =>
				node.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!.click(),
			);
		}
		expect(writeText.mock.calls).toEqual([["vk-value"], ["ok-value"]]);
		await act(async () =>
			node.querySelector<HTMLButtonElement>('button[aria-label="Копировать JSON"]')!.click(),
		);
		expect(JSON.parse(writeText.mock.calls.at(-1)![0])).toEqual({
			...payload,
			secret: "[redacted]",
		});
		await click(node, "forget-token");
		expect(node.textContent).not.toContain("vk-value");
		expect(node.textContent).not.toContain("ok-value");

		execute.mockResolvedValueOnce({ status: "ok", payload });
		await click(node, "send");
		expect(node.textContent).toContain("vk-value");
		await render(view("s-2"));
		expect(node.textContent).not.toContain("vk-value");
		expect(node.textContent).not.toContain("ok-value");
	});

	it("previews the current target's substitutions without sending, changing the draft or rendering secrets", async () => {
		const view = (id: string) => (
			<Execute
				clients={[client({ launchParams: { vk_user_id: id } })]}
				events={[]}
				execute={execute}
			/>
		);
		const { node, render } = await mount(view("42"));
		await typeInto(eventField(node)!, "VKWebAppCallAPIMethod");
		expect(action(node, "preview")).toBeNull();
		const text =
			'{"method":"users.get","params":{"user_id":"{{vk_user_id}}","user_ids":"{{vk_user_id}},2","access_token":"{{access_token}}","secret":"private"}}';
		await typeInto(paramsField(node)!, text);
		await click(node, "preview");
		const pre = node.querySelector('pre[data-testid="parameter-preview"]')!;
		expect(pre.querySelector("mark")!.textContent).toBe("42");
		expect(JSON.parse(pre.textContent).params).toEqual({
			user_id: 42,
			user_ids: "42,2",
			access_token: "[redacted]",
			secret: "[redacted]",
		});
		await render(view("17"));
		expect(JSON.parse(pre.textContent).params.user_id).toBe(17);
		expect(sendButton(node)!.disabled).toBe(true);
		await click(node, "params");
		expect(paramsField(node)!.value).toBe(text);
		expect(execute).not.toHaveBeenCalled();
	});
	it("binds launch variables to the selected page and blocks missing ones", async () => {
		const view = (launchParams: Record<string, string>) => (
			<Execute clients={[client({ launchParams })]} events={[]} execute={execute} />
		);
		const { node, render } = await mount(view({}));
		await typeInto(eventField(node)!, "VKWebAppGetUserInfo");
		const text = '{"user_id":"{{vk_user_id}}"}';
		await typeInto(paramsField(node)!, text);
		expect(sendButton(node)?.disabled).toBe(true);
		await render(view({ vk_user_id: "123" }));
		await act(async () => {
			sendButton(node)?.click();
		});
		expect(execute).toHaveBeenCalledWith("c-1", "VKWebAppGetUserInfo", { user_id: 123 }, "s-1");
		expect(paramsField(node)?.value).toBe(text);
	});
	it("renews expired OK credentials without replacing the same page's VK token", async () => {
		const { node } = await mount(
			<Execute clients={[client({ appId: "42" })]} events={[]} execute={execute} />,
		);
		await typeInto(eventField(node)!, "VKWebAppCallAPIMethod");
		execute.mockResolvedValueOnce({ status: "ok", payload: { access_token: "vk-only" } });
		await click(node, "token-menu");
		await click(document.body, "get-token");
		const vkDraft = paramsField(node)!.value;
		await typeInto(
			paramsField(node)!,
			'{"method":"users.getInfo","use_local":true,"params":{"access_token":"{{access_token}}"}}',
		);
		expect(sendButton(node)?.disabled).toBe(true);
		execute.mockResolvedValueOnce({
			status: "ok",
			payload: { local_access_token: "expired-credential", expires: 10, scope: "photos" },
		});
		await click(node, "token-menu");
		await click(document.body, "get-ok-token");
		expect(sendButton(node)?.disabled).toBe(true);
		expect(node.textContent).toContain("Токен истёк");
		expect(action(node, "token-menu")?.textContent).toBe("Обновить");
		expect(node.textContent).not.toContain("expired-credential");
		await click(node, "token-menu");
		expect(document.querySelector('[role="dialog"]')?.textContent).toContain("photos");
		execute.mockResolvedValueOnce({
			status: "ok",
			payload: { local_access_token: "ok-only", access_token: "other", expires: 0 },
		});
		await click(document.body, "get-ok-token");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppGetAuthToken",
			{ app_id: 42, scope: "", append_local: true },
			"s-1",
		);
		await click(node, "send");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppCallAPIMethod",
			{ method: "users.getInfo", use_local: true, params: { access_token: "ok-only" } },
			"s-1",
		);
		await typeInto(paramsField(node)!, vkDraft);
		await click(node, "send");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppCallAPIMethod",
			expect.objectContaining({
				params: expect.objectContaining({ access_token: "vk-only" }),
			}),
			"s-1",
		);
	});

	it("substitutes only at dispatch and drops the token when the target page reloads", async () => {
		const view = (clientId: string, sessionId: string) => (
			<Execute
				clients={[
					client({ clientId: "c-1", sessionId, appId: "42" }),
					client({ clientId: "c-2", sessionId: "s-2", appId: "42" }),
				]}
				fixedClientId={clientId}
				events={[]}
				execute={execute}
			/>
		);
		const { node, render } = await mount(view("c-1", "s-1"));
		await typeInto(eventField(node)!, "VKWebAppCallAPIMethod");
		await typeInto(paramsField(node)!, '{"method":"users.get","params":{"v":"5.131"}}');
		await click(node, "token-menu");
		await typeInto(
			document.querySelector<HTMLInputElement>('[data-testid="token-scope"]')!,
			"friends",
		);
		execute.mockResolvedValueOnce({ status: "ok", payload: { access_token: "session-only" } });
		await click(document.body, "get-token");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppGetAuthToken",
			{ app_id: 42, scope: "friends" },
			"s-1",
		);
		expect(node.textContent).not.toContain("session-only");
		expect(node.textContent).toContain("[redacted]");
		expect(node.querySelector('button[aria-label="Скопировать токен"]')).toBeNull();
		expect(paramsField(node)?.value).toContain("{{access_token}}");
		await click(node, "send");
		expect(execute).toHaveBeenLastCalledWith(
			"c-1",
			"VKWebAppCallAPIMethod",
			{ method: "users.get", params: { v: "5.131", access_token: "session-only" } },
			"s-1",
		);
		expect(paramsField(node)?.value).not.toContain("session-only");
		await render(view("c-2", "s-1"));
		expect(sendButton(node)?.disabled).toBe(true);
		await render(view("c-1", "s-1"));
		expect(sendButton(node)?.disabled).toBe(false);
		await render(view("c-1", "s-3"));
		expect(sendButton(node)?.disabled).toBe(true);
		expect(execute).toHaveBeenCalledTimes(2);
	});

	it("persists only the slot and stops resolving it after Forget, even on draft restore", async () => {
		const save = vi.fn<(draft: ExecuteDraft) => void>();
		const view = (draft: ExecuteDraft) => (
			<Execute
				clients={[client({ appId: "42" })]}
				events={[]}
				execute={execute}
				draft={draft}
				onDraftChange={save}
			/>
		);
		const initial = parseExecuteDraft({
			v: 1,
			name: "VKWebAppCallAPIMethod",
			paramsText: '{"method":"users.get","params":{"v":"5.131"}}',
		});
		const { node, render } = await mount(view(initial));
		execute.mockResolvedValueOnce({ status: "ok", payload: { access_token: "private-token" } });
		await click(node, "token-menu");
		await click(document.body, "get-token");
		const saved = save.mock.calls[0]![0];
		expect(JSON.parse(saved.paramsText)).toEqual({
			method: "users.get",
			params: { v: "5.131", access_token: "{{access_token}}" },
		});
		await render(view(saved));
		expect(sendButton(node)?.disabled).toBe(false);
		expect(action(node, "token-menu")?.textContent).toBe("Токен");
		expect(action(document.body, "forget-token")).toBeNull();
		await click(node, "token-menu");
		await click(document.body, "forget-token");
		expect(JSON.parse(save.mock.calls[1]![0].paramsText).params.access_token).toBe("");
		expect(JSON.stringify(save.mock.calls)).not.toContain("private-token");
		await render(view(saved));
		expect(sendButton(node)?.disabled).toBe(true);
	});

	it("never installs a cancelled auth response into a persisted draft", async () => {
		const draft = parseExecuteDraft({
			v: 1,
			name: "VKWebAppCallAPIMethod",
			paramsText: '{"method":"users.get","params":{"access_token":"{{access_token}}"}}',
		});
		const save = vi.fn();
		let resolve!: (result: ExecResult) => void;
		execute.mockReturnValueOnce(
			new Promise<ExecResult>(done => {
				resolve = done;
			}),
		);
		const { node } = await mount(
			<Execute
				clients={[client({ appId: "42" })]}
				events={[]}
				execute={execute}
				draft={draft}
				onDraftChange={save}
			/>,
		);
		await click(node, "token-menu");
		await click(document.body, "get-token");
		await click(node, "cancel");
		await act(async () => {
			resolve({ status: "ok", payload: { access_token: "cancelled" } });
		});
		expect(save).not.toHaveBeenCalled();
		expect(sendButton(node)?.disabled).toBe(true);
	});

	it("allows an experimental payload despite a schema warning, but blocks malformed JSON", async () => {
		const { node } = await mount(
			<Execute clients={[client()]} events={[]} execute={execute} />,
		);
		await act(async () => {
			await vi.dynamicImportSettled();
		});
		await typeInto(eventField(node)!, "VKWebAppStorageGet");
		await typeInto(paramsField(node)!, '{"keys":true}');
		expect(node.textContent).toContain("$.keys: ожидается Array<string>");
		const format = action(node, "format-json")!;
		act(() => format.click());
		expect(paramsField(node)?.value).toBe('{\n  "keys": true\n}');
		await act(async () => {
			sendButton(node)?.click();
		});
		expect(execute).toHaveBeenCalledWith("c-1", "VKWebAppStorageGet", { keys: true });
		await typeInto(paramsField(node)!, '{"keys":');
		expect(format.disabled).toBe(true);
		expect(sendButton(node)?.disabled).toBe(true);
	});

	it("without a draft the form keeps its own state", async () => {
		const { node } = await mount(
			<Execute clients={[client()]} events={[]} execute={execute} />,
		);
		expect(paramsField(node)?.value).toBe(EMPTY_PARAMS);
		await typeInto(paramsField(node)!, '{\n  "a": 1\n}');
		expect(paramsField(node)?.value).toBe('{\n  "a": 1\n}');
	});

	it("shows the draft in its fields and follows a new one", async () => {
		const first = parseExecuteDraft({
			v: 1,
			name: "VKWebAppGetUserInfo",
			paramsText: STUB_TEXT,
		});
		const { node, render } = await mount(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				draft={first}
				onDraftChange={() => {}}
			/>,
		);
		expect(eventField(node)?.value).toBe("VKWebAppGetUserInfo");
		expect(paramsField(node)?.value).toBe(STUB_TEXT);

		// another surface's save, or the stored draft landing
		const next = parseExecuteDraft({ v: 1, name: "VKWebAppInit", paramsText: "{}" });
		await render(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				draft={next}
				onDraftChange={() => {}}
			/>,
		);
		expect(eventField(node)?.value).toBe("VKWebAppInit");
		expect(paramsField(node)?.value).toBe("{}");
	});

	it("an edit reports the whole draft, the other fields intact, and keeps nothing itself", async () => {
		const onDraftChange = vi.fn();
		const draft = parseExecuteDraft({
			v: 1,
			target: "c-1",
			targetUrl: PAGE,
			name: "VKWebAppInit",
			paramsText: STUB_TEXT,
			lastAutoFill: STUB_TEXT,
		});
		const { node } = await mount(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				draft={draft}
				onDraftChange={onDraftChange}
			/>,
		);
		await typeInto(paramsField(node)!, '{"user_id": 7}');
		expect(onDraftChange).toHaveBeenCalledTimes(1);
		expect(onDraftChange).toHaveBeenCalledWith({ ...draft, paramsText: '{"user_id": 7}' });
		// controlled: until the consumer hands the edit back, the field
		// shows the draft, never a copy of its own
		expect(paramsField(node)?.value).toBe(STUB_TEXT);
	});

	it("picking an event reports the name, the stub it filled and the text it may replace", async () => {
		const onDraftChange = vi.fn();
		const draft = parseExecuteDraft({ v: 1, name: "", paramsText: EMPTY_PARAMS });
		const { node } = await mount(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				paramsStub={() => STUB}
				draft={draft}
				onDraftChange={onDraftChange}
			/>,
		);
		await typeInto(eventField(node)!, "VKWebAppGetUserInfo");
		expect(onDraftChange).toHaveBeenLastCalledWith({
			v: 1,
			target: "",
			name: "VKWebAppGetUserInfo",
			paramsText: STUB_TEXT,
			lastAutoFill: STUB_TEXT,
		});
	});

	it("a restored target whose page reloaded sends to that page's new client", async () => {
		// the registry lists the reloaded frame first; "other" is the newest
		// client, where a dead target alone would send
		const clients = [
			client({ clientId: "reloaded", url: "https://app.example.com/web/?sign=NEW" }),
			client({ clientId: "other", url: "https://other.example.com/" }),
		];
		const draft = parseExecuteDraft({
			v: 1,
			target: "dead",
			targetUrl: PAGE,
			name: "VKWebAppInit",
			paramsText: "",
		});
		const { node } = await mount(
			<Execute
				clients={clients}
				events={[]}
				execute={execute}
				draft={draft}
				onDraftChange={() => {}}
			/>,
		);
		await act(async () => {
			sendButton(node)?.click();
		});
		expect(execute).toHaveBeenCalledTimes(1);
		expect(execute).toHaveBeenCalledWith("reloaded", "VKWebAppInit", undefined);
	});

	it("undefined means not loaded yet: the form starts empty and adopts the draft when it lands", async () => {
		const { node, render } = await mount(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				draft={undefined}
				onDraftChange={() => {}}
			/>,
		);
		await typeInto(paramsField(node)!, "typed before storage answered");
		expect(paramsField(node)?.value).toBe("typed before storage answered");

		const draft = parseExecuteDraft({ v: 1, name: "VKWebAppInit", paramsText: "{}" });
		await render(
			<Execute
				clients={[client()]}
				events={[]}
				execute={execute}
				draft={draft}
				onDraftChange={() => {}}
			/>,
		);
		expect(eventField(node)?.value).toBe("VKWebAppInit");
		expect(paramsField(node)?.value).toBe("{}");
	});
});
