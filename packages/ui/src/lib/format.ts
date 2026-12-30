import { redactPayload } from "@vkma.dev/protocol";
import type { Locale } from "../i18n.tsx";

export function requestCode(name: string, params: unknown) {
	const args = JSON.stringify(redactPayload(params, "clipboard"), null, 2);
	return `await bridge.send(${JSON.stringify(name)}, ${args});`;
}

export function formatTime(ts: number): string {
	const date = new Date(ts);
	const pad = (n: number, width = 2) => String(n).padStart(width, "0");
	return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`;
}

export function formatDuration(from: number, to: number, locale: Locale = "en"): string {
	const ms = Math.max(0, to - from);
	const unit = locale === "ru" ? " мс" : "ms";
	if (ms < 1) {
		return `<1${unit}`;
	}
	if (ms < 1000) {
		return `${Math.round(ms)}${unit}`;
	}
	const seconds = (ms / 1000).toFixed(1);
	return locale === "ru" ? `${seconds.replace(".", ",")} с` : `${seconds}s`;
}

export function formatPayloadPreview(payload: unknown): string {
	if (payload === undefined) {
		return "";
	}
	if (payload === null) {
		return "null";
	}
	if (typeof payload === "string") {
		return payload;
	}
	if (
		typeof payload === "number" ||
		typeof payload === "boolean" ||
		typeof payload === "bigint"
	) {
		return String(payload);
	}
	if (typeof payload === "symbol") {
		return payload.toString();
	}
	try {
		const json = JSON.stringify(payload);
		return json.length > 160 ? `${json.slice(0, 159)}…` : json;
	} catch {
		return "[unserializable]";
	}
}

export function formatJson(payload: unknown): string {
	try {
		return JSON.stringify(payload, null, "\t") ?? "undefined";
	} catch {
		return "[unserializable]";
	}
}

const PLATFORM_LABELS: Record<string, string> = {
	"desktop-web": "Desktop",
	"mobile-web": "Mobile",
	iframe: "In frame",
	android: "Android",
	ios: "iOS",
	standalone: "Standalone",
};

const RU_PLATFORMS: Record<string, string> = {
	...PLATFORM_LABELS,
	"desktop-web": "Компьютер",
	"mobile-web": "Телефон",
	iframe: "Во фрейме",
	standalone: "Отдельно",
};

export function platformLabel(platform: string, locale: Locale = "en"): string {
	return (locale === "ru" ? RU_PLATFORMS : PLATFORM_LABELS)[platform] ?? platform;
}

export function shortId(clientId: string): string {
	return clientId.length > 8 ? clientId.slice(0, 8) : clientId;
}

export function relativeTime(ts: number, locale: Locale, now = Date.now()): string {
	const ru = locale === "ru";
	const seconds = Math.round((now - ts) / 1000);
	if (seconds < 5) {
		return ru ? "только что" : "just now";
	}
	if (seconds < 60) {
		return ru ? `${seconds} с назад` : `${seconds}s ago`;
	}
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) {
		return ru ? `${minutes} мин назад` : `${minutes}m ago`;
	}
	const hours = Math.round(minutes / 60);
	if (hours < 24) {
		return ru ? `${hours} ч назад` : `${hours}h ago`;
	}
	const days = Math.round(hours / 24);
	return ru ? `${days} дн. назад` : `${days}d ago`;
}
