import type { ClientInfo } from "@vkma.dev/protocol";

/**
 * The approve gate: new connections wait until the operator admits
 * them. A peer id lets callers reach the panel and is not an approval.
 *
 * "Always allow" remembers the client's private resume credential.
 * Denials live for this panel load and revoke any persisted grant.
 */

const GATE_KEY = "vkma:inspect:gate";
const APPROVED_KEY = "vkma:inspect:approved-credentials";
const APPROVED_CAP = 32;

function readStore(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStore(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// best effort only
	}
}

export interface TrustedClient {
	clientId: string;
	host?: string;
	platform?: string;
	appId?: string;
	connected: boolean;
}

interface Grant {
	principal: string;
	host?: string;
	platform?: string;
	appId?: string;
}

// Keep the credential private. Older grants were the principal string alone.
function readApproved(): Grant[] {
	try {
		const parsed: unknown = JSON.parse(readStore(APPROVED_KEY) ?? "[]");
		if (!Array.isArray(parsed)) {
			return [];
		}
		const grants: Grant[] = [];
		for (const item of parsed.slice(0, APPROVED_CAP)) {
			if (typeof item === "string") {
				grants.push({ principal: item });
			} else if (item && typeof item.principal === "string") {
				grants.push({
					principal: item.principal,
					host: typeof item.host === "string" ? item.host : undefined,
					platform: typeof item.platform === "string" ? item.platform : undefined,
					appId: typeof item.appId === "string" ? item.appId : undefined,
				});
			}
		}
		return grants;
	} catch {
		return [];
	}
}

function approvedClientId(principal: string): string | undefined {
	try {
		const parsed: unknown = JSON.parse(principal);
		if (
			Array.isArray(parsed) &&
			typeof parsed[0] === "string" &&
			typeof parsed[1] === "string"
		) {
			return parsed[0];
		}
	} catch {
		return undefined;
	}
	return undefined;
}

export class Gate {
	/** In-memory denials for this panel load. */
	private readonly denied = new Set<string>();

	/** The gate defaults to ON. The security posture is the product. */
	public isEnabled(): boolean {
		return readStore(GATE_KEY) !== "0";
	}

	public setEnabled(enabled: boolean): void {
		writeStore(GATE_KEY, enabled ? "1" : "0");
	}

	public isApproved(clientId: string): boolean {
		return readApproved().some(grant => grant.principal === clientId);
	}

	public trustedClients(active?: (clientId: string) => string | undefined): TrustedClient[] {
		const clients = new Map<string, TrustedClient>();
		for (const { principal, host, platform, appId } of readApproved()) {
			const clientId = approvedClientId(principal);
			if (clientId !== undefined) {
				const connected = active?.(clientId) === principal;
				if (connected || !clients.has(clientId)) {
					clients.set(clientId, { clientId, host, platform, appId, connected });
				}
			}
		}
		return [...clients.values()];
	}

	public revokeTrusted(clientId?: string): void {
		const approved = readApproved().filter(({ principal }) => {
			if (clientId !== undefined && approvedClientId(principal) !== clientId) {
				return true;
			}
			this.denied.add(principal);
			return false;
		});
		writeStore(APPROVED_KEY, JSON.stringify(approved));
	}

	public approve(principal: string, remember: boolean, info?: ClientInfo): void {
		if (!remember) {
			return;
		}
		const grant: Grant = { principal };
		if (info) {
			grant.platform = info.platform;
			grant.appId = info.appId;
			if (URL.canParse(info.url)) {
				grant.host = new URL(info.url).host;
			}
		}
		const next = [grant, ...readApproved().filter(item => item.principal !== principal)].slice(
			0,
			APPROVED_CAP,
		);
		writeStore(APPROVED_KEY, JSON.stringify(next));
	}

	/**
	 * A denial is a revocation: the persisted "Always allow" grant must
	 * die with it, or a reload re-admits the denied principal silently
	 * (the in-memory set below masks it for this panel load only).
	 */
	public deny(clientId: string): void {
		this.denied.add(clientId);
		const next = readApproved().filter(item => item.principal !== clientId);
		writeStore(APPROVED_KEY, JSON.stringify(next));
	}

	/** Rotate: trust is re-anchored to a fresh capability. Remembered
	 * approvals from the old world must not survive it. */
	public clearApproved(): void {
		writeStore(APPROVED_KEY, "[]");
	}

	public isDenied(clientId: string): boolean {
		return this.denied.has(clientId);
	}
}
