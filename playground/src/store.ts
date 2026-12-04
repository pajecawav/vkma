import bridge from "@vkma.dev/bridge";
import { useSyncExternalStore } from "react";
import * as v from "valibot";
import {
	INITIAL_INVITATIONS,
	INITIAL_LISTS,
	localDataSchema,
	type Invitation,
	type InvitationStatus,
	type ListInput,
	type Task,
	type TaskInput,
	type TaskList,
} from "./data";

export type ListFilter = "all" | "mine" | "shared";
export type SettingsStatus = "loading" | "ready" | "error";

export interface ListSettings {
	compactList: boolean;
	defaultFilter: ListFilter;
}

interface Notice {
	id: number;
	text: string;
}

interface AppState {
	lists: TaskList[];
	invitations: Invitation[];
	settings: ListSettings;
	settingsStatus: SettingsStatus;
	notice: Notice | null;
}

const DEFAULT_SETTINGS: ListSettings = {
	compactList: false,
	defaultFilter: "all",
};

const SETTINGS_KEY = "vkma-list-settings";
const LOCAL_KEY = "vkma:lists:v1";
const listeners = new Set<() => void>();
let noticeId = 0;
let state: AppState = {
	...loadLocalData(),
	settings: DEFAULT_SETTINGS,
	settingsStatus: "loading",
	notice: null,
};

function loadLocalData(): Pick<AppState, "lists" | "invitations"> {
	try {
		const raw = localStorage.getItem(LOCAL_KEY);
		if (raw !== null) {
			const result = v.safeParse(localDataSchema, JSON.parse(raw));
			if (result.success) {
				return result.output;
			}
		}
	} catch {
		// Storage can be unavailable in embedded browsers.
	}
	return { lists: INITIAL_LISTS, invitations: INITIAL_INVITATIONS };
}

function setState(patch: Partial<AppState>): void {
	state = { ...state, ...patch };
	if (patch.lists !== undefined || patch.invitations !== undefined) {
		try {
			localStorage.setItem(
				LOCAL_KEY,
				JSON.stringify({ lists: state.lists, invitations: state.invitations }),
			);
		} catch {
			// Keep the app usable for the current session.
		}
	}
	for (const listener of listeners) {
		listener();
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function getState(): AppState {
	return state;
}

export function useAppState(): AppState {
	return useSyncExternalStore(subscribe, getState, getState);
}

export function findList(id: string): TaskList | undefined {
	return state.lists.find(list => list.id === id);
}

export function invitationOf(id: string): Invitation {
	const invitation = state.invitations.find(candidate => candidate.id === id);
	if (invitation === undefined) {
		throw new Error(`Unknown invitation "${id}" — the route guard should have caught it`);
	}
	return invitation;
}

export function showNotice(text: string): void {
	setState({ notice: { id: ++noticeId, text } });
}

export function dismissNotice(): void {
	setState({ notice: null });
}

export function addList(input: ListInput): TaskList {
	const list: TaskList = {
		...input,
		id: crypto.randomUUID(),
		ownerId: "me",
		memberIds: ["me"],
		tasks: [],
	};
	setState({ lists: [list, ...state.lists] });
	return list;
}

export function updateList(id: string, input: Partial<ListInput>): void {
	setState({ lists: state.lists.map(list => (list.id === id ? { ...list, ...input } : list)) });
}

export function removeList(id: string): void {
	setState({ lists: state.lists.filter(list => list.id !== id) });
}

function changeTasks(listId: string, change: (tasks: Task[]) => Task[]): void {
	setState({
		lists: state.lists.map(list =>
			list.id === listId ? { ...list, tasks: change(list.tasks) } : list,
		),
	});
}

export function addTask(listId: string, input: TaskInput): void {
	changeTasks(listId, tasks => [...tasks, { ...input, id: crypto.randomUUID(), done: false }]);
}

export function updateTask(
	listId: string,
	id: string,
	patch: Partial<TaskInput & { done: boolean }>,
): void {
	changeTasks(listId, tasks =>
		tasks.map(task => (task.id === id ? { ...task, ...patch } : task)),
	);
}

export function answerInvitation(id: string, status: Exclude<InvitationStatus, "pending">): void {
	const invitation = invitationOf(id);
	if (invitation.status !== "pending") {
		return;
	}
	setState({
		invitations: state.invitations.map(candidate =>
			candidate.id === id ? { ...candidate, status } : candidate,
		),
		lists:
			status === "accepted"
				? [
						...state.lists,
						{
							id: `invitation-${id}`,
							title: invitation.title,
							description: invitation.note,
							ownerId: invitation.fromId,
							memberIds: [invitation.fromId, "me"],
							tasks: [],
						},
					]
				: state.lists,
	});
}

export async function loadSettings(): Promise<void> {
	setState({ settingsStatus: "loading" });
	try {
		const response = await bridge.send("VKWebAppStorageGet", { keys: [SETTINGS_KEY] });
		const raw = response.keys.find(item => item.key === SETTINGS_KEY)?.value;
		if (raw !== undefined && raw !== "") {
			setState({ settings: parseSettings(JSON.parse(raw)), settingsStatus: "ready" });
		} else {
			setState({ settingsStatus: "ready" });
		}
	} catch (error) {
		setState({ settingsStatus: "error" });
		showNotice(`Настройки не загрузились: ${errorText(error)}`);
	}
}

export async function saveSettings(settings: ListSettings): Promise<boolean> {
	setState({ settings });
	try {
		await bridge.send("VKWebAppStorageSet", {
			key: SETTINGS_KEY,
			value: JSON.stringify(settings),
		});
		setState({ settingsStatus: "ready" });
		return true;
	} catch (error) {
		setState({ settingsStatus: "error" });
		showNotice(`Не удалось сохранить настройки: ${errorText(error)}`);
		return false;
	}
}

export function resetLists(): void {
	setState({
		lists: INITIAL_LISTS,
		invitations: INITIAL_INVITATIONS,
		notice: null,
	});
	showNotice("Демо-списки и приглашения восстановлены");
}

export function errorText(error: unknown): string {
	if (typeof error === "object" && error !== null) {
		const errorType = Reflect.get(error, "error_type");
		if (typeof errorType === "string") {
			return errorType;
		}
	}
	return error instanceof Error ? error.message : "неизвестная ошибка host";
}

function parseSettings(value: unknown): ListSettings {
	if (typeof value !== "object" || value === null) {
		return DEFAULT_SETTINGS;
	}
	const record = value as Record<string, unknown>;
	const filter = record["defaultFilter"];
	return {
		compactList:
			typeof record["compactList"] === "boolean"
				? record["compactList"]
				: DEFAULT_SETTINGS.compactList,
		defaultFilter:
			filter === "all" || filter === "mine" || filter === "shared"
				? filter
				: DEFAULT_SETTINGS.defaultFilter,
	};
}
