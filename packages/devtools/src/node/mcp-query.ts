import { createHmac, randomBytes } from "node:crypto";
import type { WireEvent } from "../shared/protocol.ts";
import { isLaunchParamKey } from "../shared/protocol.ts";
import { bounded, bytes, redact, RESPONSE_BYTES, safeUrl } from "./mcp-redact.ts";
import type { DevtoolsStore } from "./store.ts";

const text = { type: "string", minLength: 1, maxLength: 512 } as const;
const integer = (maximum: number, defaultValue?: number) => ({
	type: "integer",
	minimum: 0,
	maximum,
	...(defaultValue === undefined ? {} : { default: defaultValue }),
});
const filters = {
	clientId: text,
	kind: { type: "string", enum: ["send", "response", "event"] },
	name: text,
	ok: { type: "boolean" },
	query: text,
	since: { type: "number", minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
	until: { type: "number", minimum: 0, maximum: Number.MAX_SAFE_INTEGER },
	limit: { ...integer(100, 30), minimum: 1 },
	includePayload: { type: "boolean", default: false },
};
export const mcpSchemas = {
	execute: {
		type: "object",
		properties: { clientId: text, name: text, params: { type: "object" } },
		required: ["clientId", "name"],
		additionalProperties: false,
	},
	wait: {
		type: "object",
		properties: {
			...filters,
			runId: text,
			sessionId: text,
			afterSeq: integer(Number.MAX_SAFE_INTEGER),
			timeoutMs: integer(30_000, 10_000),
		},
		required: ["clientId", "runId", "sessionId", "afterSeq"],
		additionalProperties: false,
	},
	request: {
		type: "object",
		properties: {
			clientId: text,
			requestSeq: { ...integer(Number.MAX_SAFE_INTEGER), minimum: 1 },
			runId: text,
			sessionId: text,
			contextBefore: integer(10, 2),
			contextAfter: integer(10, 2),
			includePayload: { type: "boolean", default: true },
		},
		required: ["clientId", "requestSeq"],
		additionalProperties: false,
	},
	list: { type: "object", properties: {}, additionalProperties: false },
	query: {
		type: "object",
		properties: {
			...filters,
			tail: {
				...integer(100),
				minimum: 1,
				description:
					"Search the last N retained rows of this client before applying filters.",
			},
			cursor: { type: "string", maxLength: 8192 },
		},
		required: ["clientId"],
		additionalProperties: false,
	},
};

type Input = Record<string, unknown> &
	Partial<
		Record<
			| "clientId"
			| "kind"
			| "name"
			| "ok"
			| "query"
			| "since"
			| "until"
			| "limit"
			| "tail"
			| "includePayload"
			| "runId"
			| "sessionId"
			| "requestSeq"
			| "contextBefore"
			| "contextAfter"
			| "afterSeq"
			| "timeoutMs"
			| "cursor",
			unknown
		>
	>;
/** Plain tools do not receive RPC validation. Keep runtime checks aligned with the advertised schema. */
export function validate(
	input: unknown,
	schema: { properties: object; required?: string[] },
): Input {
	if (!input || typeof input !== "object" || Array.isArray(input)) {
		throw new Error("Expected an object");
	}
	const value = input as Input;
	const properties = schema.properties as Record<
		string,
		{
			type: string;
			minimum?: number;
			maximum?: number;
			minLength?: number;
			maxLength?: number;
			enum?: string[];
		}
	>;
	for (const key of schema.required ?? []) {
		if (!Object.hasOwn(value, key) || value[key] === undefined) {
			throw new Error(`Missing ${key}`);
		}
	}
	for (const [key, val] of Object.entries(value)) {
		const rule = properties[key];
		if (!Object.hasOwn(properties, key) || !rule) {
			throw new Error(`Unknown field ${key}`);
		}
		if (rule.type === "object") {
			if (!val || typeof val !== "object" || Array.isArray(val)) {
				throw new Error(`Invalid ${key}`);
			}
		} else if (rule.type === "integer" || rule.type === "number") {
			if (
				typeof val !== "number" ||
				!Number.isFinite(val) ||
				(rule.type === "integer" && !Number.isSafeInteger(val)) ||
				val < (rule.minimum ?? 0) ||
				val > (rule.maximum ?? Number.MAX_SAFE_INTEGER)
			) {
				throw new Error(`Invalid ${key}`);
			}
		} else if (typeof val !== rule.type) {
			throw new Error(`Invalid ${key}`);
		}
		if (
			typeof val === "string" &&
			(val.length < (rule.minLength ?? 0) ||
				val.length > (rule.maxLength ?? Infinity) ||
				(rule.enum && !rule.enum.includes(val)))
		) {
			throw new Error(`Invalid ${key}`);
		}
	}
	if (
		typeof value.since === "number" &&
		typeof value.until === "number" &&
		value.since > value.until
	) {
		throw new Error("since must not exceed until");
	}
	return value;
}

interface Cursor {
	v: 1;
	runId: string;
	sessionId: string;
	clientId: string;
	fingerprint: string;
	upper: number;
	examined: number;
}

export class McpQueries {
	private readonly secret = randomBytes(32);
	private waiters = 0;
	public constructor(protected readonly store: DevtoolsStore) {}

	protected target(clientId: string, scope?: string) {
		if (scope !== undefined && scope !== clientId) {
			return { status: "forbidden" } as const;
		}
		if (!this.store.getClient(clientId)) {
			return { status: "unknown-client" } as const;
		}
		return undefined;
	}

	public list(input: unknown, scope?: string): unknown {
		validate(input, mcpSchemas.list);
		const clients = this.store
			.listClients()
			.filter(c => scope === undefined || c.clientId === scope)
			.map(c => {
				const item = {
					clientId: c.clientId,
					sessionId: c.sessionId,
					online: c.online,
					bridge: c.bridge,
					platform: redact(c.platform),
					url: safeUrl(c.url),
					launchParams: redact(
						Object.fromEntries(
							Object.entries(c.launchParams ?? {}).filter(([key]) =>
								isLaunchParamKey(key),
							),
						),
					),
				};
				let truncated = false;
				if (bytes(item) > 2000) {
					item.launchParams = { $truncated: true };
					truncated = true;
				}
				if (bytes(item) > 2000) {
					item.url = "[truncated]";
					item.platform = "[truncated]";
					truncated = true;
				}
				return Object.assign(item, truncated ? { truncated: true } : {});
			});
		return bounded({
			status: "ok",
			runId: this.store.runId,
			lastSeq: this.store.lastSeq,
			clients,
		});
	}

	protected row(event: WireEvent, includePayload: boolean): Record<string, unknown> {
		// Explicit projection: source rows are untrusted; spreading an event
		// would bypass redaction for unexpected fields outside `payload`.
		const metadata = {
			id: typeof event.id === "number" ? event.id : null,
			ts: typeof event.ts === "number" ? event.ts : null,
			clientId: event.clientId,
			seq: event.seq,
			runId: event.runId,
			direction:
				event.direction === "in" || event.direction === "out"
					? event.direction
					: "[invalid]",
			kind: ["send", "response", "event"].includes(event.kind) ? event.kind : "[invalid]",
			reqId: typeof event.reqId === "number" ? event.reqId : undefined,
			ok: typeof event.ok === "boolean" ? event.ok : undefined,
		};
		const name = typeof event.name === "string" ? redact(event.name) : "[invalid]";
		const row = {
			...metadata,
			name,
			...(includePayload ? { payload: redact(event.payload) } : {}),
		};
		return bytes(row) <= 8192
			? row
			: { ...metadata, name, payload: "[truncated]", truncated: true };
	}

	protected matches(event: WireEvent, input: Input): boolean {
		if (input.kind !== undefined && event.kind !== input.kind) {
			return false;
		}
		if (input.name !== undefined && event.name !== input.name) {
			return false;
		}
		if (input.ok !== undefined && event.ok !== input.ok) {
			return false;
		}
		if (typeof input.since === "number" && event.ts < input.since) {
			return false;
		}
		if (typeof input.until === "number" && event.ts > input.until) {
			return false;
		}
		if (input.query === undefined) {
			return true;
		}
		const preview = this.row(event, true);
		return JSON.stringify([preview["name"], preview["payload"]])
			.toLowerCase()
			.includes((input.query as string).toLowerCase());
	}

	public request(input: unknown, scope?: string): unknown {
		const value = validate(input, mcpSchemas.request);
		const clientId = value.clientId as string;
		const failure = this.target(clientId, scope);
		if (failure) {
			return failure;
		}
		const retention = this.store.retentionOf(clientId)!;
		if (
			(value.runId !== undefined && value.runId !== this.store.runId) ||
			(value.sessionId !== undefined && value.sessionId !== retention.sessionId)
		) {
			return { status: "reset" };
		}
		const requestSeq = value.requestSeq as number;
		const rows = this.store
			.snapshotEvents()
			.filter(e => e.clientId === clientId && e.seq > retention.startSeq);
		const index = rows.findIndex(e => e.seq === requestSeq);
		if (index === -1) {
			return {
				status:
					requestSeq > retention.startSeq && requestSeq <= retention.droppedThrough
						? "history-loss"
						: "missing-request",
			};
		}
		const request = rows[index]!;
		if (request.kind !== "send") {
			return { status: "wrong-kind" };
		}
		const response = rows
			.slice(index + 1)
			.find(e => e.kind === "response" && e.reqId === request.id);
		const payload = value.includePayload !== false;
		// Detail is bounded separately so a large payload cannot consume context's budget.
		const detail = (e: WireEvent) => this.row(e, payload);
		const before = rows.slice(Math.max(0, index - Number(value.contextBefore ?? 2)), index);
		const after = rows.slice(index + 1, index + 1 + Number(value.contextAfter ?? 2));
		let context = [...before, ...after].map(detail);
		const base = {
			status: response ? "answered" : "unanswered-observed",
			runId: this.store.runId,
			sessionId: retention.sessionId,
			lastSeq: this.store.lastSeq,
			request: detail(request),
			response: response ? detail(response) : null,
			durationMs: response && response.ts >= request.ts ? response.ts - request.ts : null,
			incompleteHistory: retention.droppedThrough > retention.startSeq,
		};
		let contextTruncated = false;
		while (
			context.length > 0 &&
			bytes({ ...base, context, contextTruncated }) > RESPONSE_BYTES - 128
		) {
			context = context.slice(0, -1);
			contextTruncated = true;
		}
		return bounded({ ...base, context, contextTruncated });
	}

	public wait(input: unknown, scope?: string): Promise<unknown> {
		const value = validate(input, mcpSchemas.wait);
		const clientId = value.clientId as string;
		const failure = this.target(clientId, scope);
		if (failure) {
			return Promise.resolve(failure);
		}
		if (
			value.runId !== this.store.runId ||
			value.sessionId !== this.store.getClient(clientId)!.sessionId
		) {
			return Promise.resolve({ status: "reset" });
		}
		if (Number(value.afterSeq) > this.store.lastSeq) {
			throw new Error("afterSeq exceeds the current watermark");
		}
		const check = (): unknown => {
			const targetFailure = this.target(clientId, scope);
			if (targetFailure) {
				return targetFailure;
			}
			const retention = this.store.retentionOf(clientId)!;
			if (value.runId !== this.store.runId || value.sessionId !== retention.sessionId) {
				return { status: "reset" };
			}
			if (retention.droppedThrough > Math.max(Number(value.afterSeq), retention.startSeq)) {
				return { status: "history-loss" };
			}
			const events: Record<string, unknown>[] = [];
			let used = 0;
			let nextAfterSeq = Number(value.afterSeq);
			for (const event of this.store.snapshotEvents()) {
				if (
					event.clientId !== clientId ||
					event.seq <= retention.startSeq ||
					event.seq <= Number(value.afterSeq) ||
					!this.matches(event, value)
				) {
					continue;
				}
				const row = this.row(event, value.includePayload === true);
				if (
					events.length >= Number(value.limit ?? 30) ||
					used + bytes(row) > RESPONSE_BYTES - 2048
				) {
					break;
				}
				used += bytes(row);
				events.push(row);
				nextAfterSeq = event.seq;
			}
			return events.length > 0
				? bounded({
						status: "matched",
						runId: this.store.runId,
						sessionId: retention.sessionId,
						lastSeq: this.store.lastSeq,
						nextAfterSeq,
						events,
					})
				: undefined;
		};
		const immediate = check();
		if (immediate !== undefined) {
			return Promise.resolve(immediate);
		}
		if (this.waiters >= 32) {
			return Promise.resolve({ status: "waiter-limit" });
		}
		this.waiters++;
		return new Promise(resolve => {
			let done = false;
			let unsubscribe = () => {};
			let timer: ReturnType<typeof setTimeout> | undefined;
			const finish = (result: unknown) => {
				if (done) {
					return;
				}
				done = true;
				unsubscribe();
				clearTimeout(timer);
				this.waiters--;
				resolve(result);
			};
			const recheck = () => {
				const result = check();
				if (result !== undefined) {
					finish(result);
				}
			};
			// Subscribe, arm, recheck synchronously: no snapshot/subscription gap.
			try {
				unsubscribe = this.store.onChange(recheck);
			} catch {
				finish({ status: "waiter-limit" });
				return;
			}
			timer = setTimeout(
				() =>
					finish({
						status: "timeout",
						runId: this.store.runId,
						sessionId: value.sessionId,
						lastSeq: this.store.lastSeq,
						nextAfterSeq: this.store.lastSeq,
						events: [],
					}),
				Number(value.timeoutMs ?? 10_000),
			);
			recheck();
		});
	}

	public query(input: unknown, scope?: string): unknown {
		const value = validate(input, mcpSchemas.query);
		const clientId = value.clientId as string;
		const failure = this.target(clientId, scope);
		if (failure) {
			return failure;
		}
		const retention = this.store.retentionOf(clientId)!;
		const fingerprint = JSON.stringify(
			[...Object.keys(filters), "tail"].map(key => [key, value[key] ?? null]),
		);
		let upper = this.store.lastSeq;
		let examined = retention.startSeq;
		if (value.cursor !== undefined) {
			const cursor = this.decode(value.cursor as string);
			if (cursor.clientId !== clientId || cursor.fingerprint !== fingerprint) {
				throw new Error("Cursor does not match query");
			}
			if (cursor.runId !== this.store.runId || cursor.sessionId !== retention.sessionId) {
				return { status: "reset" };
			}
			upper = cursor.upper;
			examined = cursor.examined;
			if (retention.droppedThrough > examined) {
				return { status: "expired" };
			}
		}
		const retained = this.store
			.snapshotEvents()
			.filter(e => e.clientId === clientId && e.seq > retention.startSeq && e.seq <= upper);
		// Window the pinned snapshot, not each page or the moving live tail.
		const window = typeof value.tail === "number" ? retained.slice(-value.tail) : retained;
		const rows = window.filter(e => e.seq > examined);
		const events: Record<string, unknown>[] = [];
		let used = 0;
		for (const event of rows) {
			if (this.matches(event, value)) {
				const row = this.row(event, value.includePayload === true);
				if (
					events.length >= Number(value.limit ?? 30) ||
					used + bytes(row) > RESPONSE_BYTES - 12000
				) {
					break;
				}
				events.push(row);
				used += bytes(row);
			}
			examined = event.seq;
		}
		const more = rows.some(e => e.seq > examined);
		return bounded({
			status: "ok",
			runId: this.store.runId,
			sessionId: retention.sessionId,
			lastSeq: upper,
			retainedFromSeq: retained[0]?.seq ?? null,
			retainedThroughSeq: retained.at(-1)?.seq ?? null,
			droppedThrough: retention.droppedThrough,
			incompleteHistory: retention.droppedThrough > retention.startSeq,
			events,
			cursor: more
				? this.encode({
						v: 1,
						runId: this.store.runId,
						sessionId: retention.sessionId,
						clientId,
						fingerprint,
						upper,
						examined,
					})
				: null,
		});
	}

	private encode(cursor: Cursor): string {
		const body = Buffer.from(JSON.stringify(cursor)).toString("base64url");
		return `${body}.${createHmac("sha256", this.secret).update(body).digest("base64url")}`;
	}
	private decode(value: string): Cursor {
		const [body, signature, extra] = value.split(".");
		if (!body || extra !== undefined || !signature || !/^[\w-]{43}$/.test(signature)) {
			throw new Error("Invalid cursor");
		}
		try {
			const cursor = JSON.parse(Buffer.from(body, "base64url").toString()) as Cursor;
			if (
				cursor.v !== 1 ||
				typeof cursor.runId !== "string" ||
				typeof cursor.sessionId !== "string" ||
				typeof cursor.clientId !== "string" ||
				typeof cursor.fingerprint !== "string" ||
				!Number.isSafeInteger(cursor.upper) ||
				!Number.isSafeInteger(cursor.examined) ||
				cursor.examined < 0 ||
				cursor.examined > cursor.upper
			) {
				throw new Error();
			}
			// A foreign run can only produce `reset`, never a read. Its signing
			// key died with that process; current-run cursors must authenticate.
			if (
				cursor.runId === this.store.runId &&
				(signature !== createHmac("sha256", this.secret).update(body).digest("base64url") ||
					cursor.upper > this.store.lastSeq)
			) {
				throw new Error();
			}
			return cursor;
		} catch {
			throw new Error("Invalid cursor");
		}
	}
}
