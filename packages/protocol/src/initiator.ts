/** Browser coordinates are 1-based. Only the Vite server may add an editor target. */
export interface CallFrame {
	file: string;
	line: number;
	column: number;
	name?: string;
	/** Server-derived source map hint, never trusted from a page. */
	ignored?: boolean;
	library?: string;
	editor?: { file: string; base: string };
}

export const MAX_FRAMES = 10;

/** Match Vite file URLs against the server's module graph without transmitting
 * absolute paths. This is a lookup hint only, not an editor target. */
export function linkedModuleKey(path: string): string {
	let hash = 5381;
	for (let i = 0; i < path.length; i++) {
		hash = (Math.imul(hash, 33) + path.charCodeAt(i)) >>> 0;
	}
	return `/@linked/${hash.toString(36)}/${path.slice(path.lastIndexOf("/") + 1)}`;
}

/** Rebuild rather than spread foreign frames: no raw URLs or client-supplied editor targets. */
export function readFrames(value: unknown): CallFrame[] | undefined {
	if (!Array.isArray(value)) {
		return undefined;
	}
	const frames: CallFrame[] = [];
	for (const item of value.slice(0, MAX_FRAMES)) {
		if (!item || typeof item !== "object") {
			continue;
		}
		const { file, line, column, name } = item as CallFrame;
		if (
			typeof file !== "string" ||
			file.length > 512 ||
			!file.startsWith("/") ||
			/[?#:\\\s]/.test(file) ||
			file.startsWith("//") ||
			file.includes("/@fs/") ||
			!Number.isSafeInteger(line) ||
			line < 1 ||
			!Number.isSafeInteger(column) ||
			column < 1
		) {
			continue;
		}
		const frame: CallFrame = { file, line, column };
		if (typeof name === "string" && /^[\w$.<>-]{1,100}$/.test(name)) {
			frame.name = name;
		}
		frames.push(frame);
	}
	return frames.length ? frames : undefined;
}

/**
 * V8: `at fn (url:line:col)` or `at url:line:col`; Gecko/WebKit: `fn@url:line:col`.
 * A direct tap runs inside emit → Promise executor → send, even in a single
 * minified bundle. Count URL frames only (the native Promise has none).
 * A raw transport has no tap boundary; keep its app-side transport frames.
 */
export function parseInitiator(
	stack: string,
	origin?: string,
	direct = true,
): CallFrame[] | undefined {
	const frames: CallFrame[] = [];
	let skip = direct ? -1 : 0;
	for (const raw of stack.slice(0, 32768).split("\n", 50)) {
		const match = /^(?:at (?:([^()]*) \()?|([^@]*)@)(https?:\/\/\S+):(\d+):(\d+)\)?$/.exec(
			raw.trim(),
		);
		if (!match) {
			continue;
		}
		const name = (match[1] ?? match[2] ?? "").replace(/^async /, "");
		if (skip < 0) {
			if (/(?:^|\.)emit$/.test(name)) {
				skip = 2;
			}
			continue;
		}
		if (skip > 0) {
			skip--;
			continue;
		}
		let url: URL;
		try {
			url = new URL(match[3]!);
		} catch {
			continue;
		}
		let file = url.pathname;
		const fsIndex = file.indexOf("/@fs/");
		if (fsIndex !== -1) {
			// Only the same-origin dev collector can resolve these. Inspector
			// must never forward the machine path, even behind a custom base.
			if (!origin || url.origin !== origin) {
				continue;
			}
			try {
				file = linkedModuleKey(decodeURI(file.slice(fsIndex)));
			} catch {
				continue;
			}
		}
		if (direct && file.endsWith("/inject.js")) {
			// Execute originates in the collector, not in application code.
			return undefined;
		}
		if ((origin && url.origin !== origin) || file.endsWith("/inspector.js")) {
			continue;
		}
		frames.push({ file, line: Number(match[4]), column: Number(match[5]), name });
		if (frames.length === MAX_FRAMES) {
			break;
		}
	}
	return readFrames(frames);
}

/** Stack formatting is page-controlled and can throw. Never interrupt a send. */
export function captureInitiator(origin?: string, direct = true): CallFrame[] | undefined {
	try {
		return parseInitiator(new Error().stack ?? "", origin, direct);
	} catch {
		return undefined;
	}
}
