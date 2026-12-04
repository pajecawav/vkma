/**
 * Secret redaction for logs, error details, and `--json` events.
 *
 * Two layers:
 * 1. Exact-value replacement: every registered secret (access token, etc.)
 *    longer than a small threshold is replaced with `***` wherever it occurs.
 * 2. Structural replacement: `access_token`-style query parameters are masked
 *    even when the exact value was never registered (defense in depth.
 *    Upstream leaks the token into GET query strings).
 */
import type { ResolvedConfig } from "./config/schema.ts";

const MIN_SECRET_LENGTH = 8;

const REDACTED = "***";

const TOKEN_QUERY_RE =
	/([?&](?:access_token|refresh_token|token|code|client_secret|device_id|key)=)[^&\s]*/gi;
const URL_USERINFO_RE = /(\bhttps?:\/\/)[^/\s@]+@/gi;

/** Network diagnostics retain only the origin, never an opaque path or query. */
export function diagnosticOrigin(value: string): string | undefined {
	const url = URL.parse(value);
	return url?.protocol === "https:" || url?.protocol === "http:" ? url.origin : undefined;
}

export function redactConfig(config: ResolvedConfig): ResolvedConfig {
	return {
		...config,
		endpoints: { ...config.endpoints },
		accessToken: config.accessToken === undefined ? undefined : REDACTED,
		proxy:
			config.proxy === undefined ? undefined : (diagnosticOrigin(config.proxy) ?? REDACTED),
		apiHost: safeBaseUrl(config.apiHost),
		oauthHost: safeBaseUrl(config.oauthHost),
	};
}

function safeBaseUrl(value: string): string {
	const url = URL.parse(value);
	if (url === null || (url.protocol !== "https:" && url.protocol !== "http:")) {
		return REDACTED;
	}
	return `${url.origin}${url.pathname}`;
}

export interface Redactor {
	/** Registers a secret value to be masked everywhere. */
	add(secret: string | undefined | null): void;
	/** Masks known secrets inside a string. */
	redactString(value: string): string;
	/** Returns a deep copy of `value` with all secret occurrences masked. */
	redact<T>(value: T): T;
}

export function createRedactor(): Redactor {
	const secrets = new Set<string>();

	function redactString(value: string): string {
		let result = value
			.replace(URL_USERINFO_RE, `$1${REDACTED}@`)
			.replace(TOKEN_QUERY_RE, `$1${REDACTED}`);
		for (const secret of secrets) {
			if (secret.length >= MIN_SECRET_LENGTH && result.includes(secret)) {
				result = result.split(secret).join(REDACTED);
			}
		}
		return result;
	}

	function redact<T>(value: T, seen: WeakSet<object>): T {
		if (typeof value === "string") {
			return redactString(value) as T;
		}
		if (value instanceof Date) {
			// Dates must survive redaction as ISO strings. Flattening them
			// to {} silently destroyed error diagnostics.
			return value.toISOString() as T;
		}
		if (Array.isArray(value)) {
			return value.map(item => redact(item, seen)) as T;
		}
		if (value !== null && typeof value === "object") {
			if (seen.has(value)) {
				return "[Circular]" as T;
			}
			seen.add(value);
			const source = value as Record<string, unknown>;
			const out: Record<string, unknown> = {};
			for (const key of Object.keys(source)) {
				out[key] = redact(source[key], seen);
			}
			return out as T;
		}
		return value;
	}

	return {
		add(secret: string | undefined | null): void {
			if (typeof secret === "string" && secret.length > 0) {
				secrets.add(secret);
			}
		},
		redactString,
		redact: <T>(value: T): T => redact(value, new WeakSet()),
	};
}
