import { DeployError, type DeployErrorKind } from "../errors.ts";

/** Validate the first hop; the transports separately reject redirects. */
export function httpsDestination(value: string, label: string, kind: DeployErrorKind): URL {
	const url = URL.parse(value);
	if (url === null || url.protocol !== "https:" || url.username || url.password || url.hash) {
		throw new DeployError(
			kind,
			`${label} must be an HTTPS URL without credentials or a fragment`,
			{
				code: "E_BAD_DESTINATION",
			},
		);
	}
	return url;
}

export function assertTrustedHost(
	value: string,
	defaultHost: string,
	label: string,
	allowCustomHosts: boolean | undefined,
): void {
	const url = httpsBase(value, label);
	if (url.origin !== new URL(defaultHost).origin && !allowCustomHosts) {
		throw new DeployError(
			"config",
			`${label} uses a custom origin (${url.origin}). If you trust it, opt in with --allow-custom-hosts (CLI) or allowCustomHosts (library).`,
			{ code: "E_UNTRUSTED_HOST" },
		);
	}
}

export function httpsBase(value: string, label: string): URL {
	const url = httpsDestination(value, label, "config");
	if (value.includes("?") || value.includes("#")) {
		throw new DeployError("config", `${label} must not include a query`, {
			code: "E_BAD_DESTINATION",
		});
	}
	return url;
}

// oxlint-disable-next-line eslint/no-control-regex
const URL_CONTROL = /[\s\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/;

/** Hosting URLs are displayed in terminals and may be exported one per CI log line. */
export function isHostingUrl(value: unknown): value is string {
	if (typeof value !== "string" || URL_CONTROL.test(value)) {
		return false;
	}
	const url = URL.parse(value);
	return (
		url !== null &&
		(url.protocol === "https:" || url.protocol === "http:") &&
		url.username === "" &&
		url.password === ""
	);
}
