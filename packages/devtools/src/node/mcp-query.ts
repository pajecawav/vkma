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
	since: { type: "number", minimum: 0 },
	until: { type: "number", minimum: 0 },
	limit: { ...integer(100, 30), minimum: 1 },
	includePayload: { type: "boolean", default: false },
};
export const mcpSchemas = {
	list: { type: "object", properties: {}, additionalProperties: false },
	query: {
		type: "object",
		properties: { ...filters, cursor: { type: "string", maxLength: 8192 } },
		required: ["clientId"],
		additionalProperties: false,
	},
};

type Input = Record<string, unknown>;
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
		if (value[key] === undefined) {
			throw new Error(`Missing ${key}`);
		}
	}
	for (const [key, val] of Object.entries(value)) {
		const rule = properties[key];
		if (!rule) {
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
			.map(c => ({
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
			}));
		return bounded({
			status: "ok",
			runId: this.store.runId,
			lastSeq: this.store.lastSeq,
			clients,
		});
	}

	protected row(event: WireEvent, includePayload: boolean): Record<string, unknown> {
		const { payload, ...metadata } = event;
		const row = {
			...metadata,
			name: redact(event.name),
			...(includePayload ? { payload: redact(payload) } : {}),
		};
		return bytes(row) <= 8192
			? row
			: { ...metadata, name: redact(event.name), payload: "[truncated]", truncated: true };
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
		return (
			input.query === undefined ||
			JSON.stringify([redact(event.name), redact(event.payload)])
				.toLowerCase()
				.includes((input.query as string).toLowerCase())
		);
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
			Object.keys(filters).map(key => [key, value[key] ?? null]),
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
		const rows = this.store
			.snapshotEvents()
			.filter(
				e =>
					e.clientId === clientId &&
					e.seq > retention.startSeq &&
					e.seq > examined &&
					e.seq <= upper,
			);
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
			retainedFromSeq: rows[0]?.seq ?? null,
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
		if (
			!body ||
			extra !== undefined ||
			signature !== createHmac("sha256", this.secret).update(body).digest("base64url")
		) {
			throw new Error("Invalid cursor");
		}
		try {
			const cursor = JSON.parse(Buffer.from(body, "base64url").toString()) as Cursor;
			if (
				cursor.v !== 1 ||
				!Number.isSafeInteger(cursor.upper) ||
				!Number.isSafeInteger(cursor.examined) ||
				cursor.examined > cursor.upper
			) {
				throw new Error();
			}
			return cursor;
		} catch {
			throw new Error("Invalid cursor");
		}
	}
}
