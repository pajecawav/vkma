import { localText } from "@vkma.dev/protocol";

/** Both modern launch credentials and the legacy game params. */
export const SENSITIVE_PARAMS = new Set(["sign", "access_token", "auth_key", "sid", "secret"]);

/** Mask sensitive query/hash values inside a url string. */
export function scrubUrl(url: string): string {
	return localText(url, "•••••");
}
