import bridge, { bridgeTap } from "@vkma.dev/bridge";
import { DEFAULT_IGNORED_EVENTS } from "@vkma.dev/ui";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
	decodeCall,
	encodeCall,
	isObject,
	isShareable,
	parseCall,
	withCall,
	type Call,
} from "./call";

type BridgeTapEvent = ReturnType<typeof bridgeTap.drain>[number];

export const launch = new URLSearchParams(location.search);
export const appId = Number(launch.get("vk_app_id"));
export const appUrl = `https://vk.ru/app${appId}`;

const servicePrefix = "sandbox_service_";
let sequence = 0;
export function serviceParams() {
	return { request_id: servicePrefix + ++sequence };
}

export interface Entry {
	head: BridgeTapEvent;
	reply?: BridgeTapEvent;
	internal: boolean;
}

// Other bridge instances on the page (including Inspector) share this tap.
// Keep non-replayable traffic visible even if it is not valid editor input.
export function replayCall(event: BridgeTapEvent) {
	if (event.kind !== "send") {
		return;
	}
	try {
		return parseCall(event.name, event.payload ?? {});
	} catch {
		return;
	}
}

function isInternal(event: BridgeTapEvent) {
	const id = isObject(event.payload) ? event.payload.request_id : undefined;
	return (
		(typeof id === "string" && id.startsWith(servicePrefix)) ||
		(event.kind === "event" && DEFAULT_IGNORED_EVENTS.includes(event.name))
	);
}

function isLocationEvent(name: string) {
	return name === "VKWebAppChangeFragment" || name === "VKWebAppLocationChanged";
}

export function groupEvents(events: BridgeTapEvent[]) {
	const entries: Entry[] = [];
	const requests = new Map<number, Entry>();
	const locations = new Map<string, number>();
	for (const event of events) {
		if (event.name === "vk-connect") {
			continue;
		}
		const request = event.reqId !== undefined && requests.get(event.reqId);
		if (request) {
			request.reply = event;
			continue;
		}
		const entry = { head: event, internal: isInternal(event) };
		const location = isObject(event.payload) ? event.payload.location : undefined;
		if (typeof location === "string") {
			if (event.name === "VKWebAppSetLocation" && event.kind === "send") {
				locations.set(location, entry.internal ? event.ts + 3000 : 0);
			} else if (isLocationEvent(event.name) && event.ts < (locations.get(location) ?? 0)) {
				entry.internal = true;
			}
		}
		entries.push(entry);
		if (event.kind === "send") {
			requests.set(event.id, entry);
		}
	}
	return entries.toReversed();
}

// Subscribe before reading the ring: renders and tab changes must not drop
// events. Clear only moves this viewer's cursor, never the Inspector's.
let snapshot: BridgeTapEvent[] = [];
function subscribe(notify: () => void) {
	const stop = bridgeTap.subscribe(event => {
		snapshot = [...snapshot.slice(-499), event];
		notify();
	});
	snapshot = bridgeTap.drain();
	return stop;
}

export function useTimeline() {
	const events = useSyncExternalStore(subscribe, () => snapshot);
	const [cursor, setCursor] = useState(-1);
	const entries = useMemo(
		() => groupEvents(events.filter(event => event.id > cursor)),
		[events, cursor],
	);
	return { entries, clear: () => setCursor(events.at(-1)?.id ?? -1) };
}

/** VK and the iframe each have their own URL. Keep the editor usable if VK refuses writes. */
export function useLocationSync(
	encoded: string | undefined,
	tab: string | null,
	restore: (call?: Call, path?: string) => void,
	notify: (message: string) => void,
) {
	const pending = useRef(new Map<string, number>());
	const localOnly = useRef(false);
	const last = useRef(location.hash.slice(1));
	const timer = useRef<number | undefined>(undefined);
	useEffect(() => {
		function receive(hash: string) {
			const fragment = hash.replace(/^#/, "");
			const path = new URLSearchParams(fragment).get("path");
			const expires = pending.current.get(fragment);
			if (expires && expires > Date.now()) {
				return;
			}
			try {
				const call = decodeCall(fragment);
				if (call) {
					clearTimeout(timer.current);
					const safe = isShareable(call) ? encodeCall(call) : "";
					const next = withCall(location.hash, safe);
					history.replaceState(
						history.state,
						"",
						location.pathname + location.search + (next ? `#?${next}` : ""),
					);
					restore(call, path ?? undefined);
				} else if (path) {
					restore(undefined, path);
				}
			} catch {
				notify("Не удалось прочитать запрос из ссылки");
			}
		}
		// The router handles Back, including masked modal entries. Only a
		// different request in a manually edited hash should replace a draft.
		const onHash = (event: HashChangeEvent) => {
			const previous = new URL(event.oldURL).hash;
			const payload = (hash: string) =>
				new URLSearchParams(hash.replace(/^#\??/, "")).get("call");
			if (location.hash.startsWith("#/") || payload(previous) !== payload(location.hash)) {
				receive(location.hash);
			}
		};
		window.addEventListener("hashchange", onHash);
		const stop = bridge.subscribe(({ detail }) => {
			if (isLocationEvent(detail.type)) {
				const data: unknown = detail.data;
				if (isObject(data) && typeof data.location === "string") {
					receive(data.location);
				}
			}
		});
		return () => {
			stop();
			window.removeEventListener("hashchange", onHash);
		};
	}, [restore, notify]);
	useEffect(() => {
		if (encoded === undefined || !tab) {
			return;
		}
		timer.current = window.setTimeout(() => {
			const params = withCall(location.hash, encoded);
			const fragment = params ? `?${params}` : "";
			if (fragment !== location.hash.slice(1)) {
				history.replaceState(
					history.state,
					"",
					location.pathname + location.search + (fragment ? `#${fragment}` : ""),
				);
			}
			if (fragment === last.current) {
				return;
			}
			last.current = fragment;
			if (localOnly.current) {
				return;
			}
			const sent = pending.current;
			for (const [value, expires] of sent) {
				if (expires < Date.now()) {
					sent.delete(value);
				}
			}
			sent.set(fragment, Date.now() + 3000);
			void bridge
				.send(
					"VKWebAppSetLocation",
					{
						location: fragment,
						replace_state: true,
						...serviceParams(),
					},
					{ timeout: 5000 },
				)
				.catch(() => {
					localOnly.current = true;
					notify("VK не обновил адрес. Используйте «Скопировать ссылку».");
				});
		}, 450);
		return () => clearTimeout(timer.current);
	}, [encoded, tab, notify]);
	return () => clearTimeout(timer.current);
}
