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

function readApproved(): string[] {
	try {
		const parsed: unknown = JSON.parse(readStore(APPROVED_KEY) ?? "[]");
		return Array.isArray(parsed)
			? parsed.filter((id): id is string => typeof id === "string")
			: [];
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
		return readApproved().includes(clientId);
	}

	public approvedClientIds(): Set<string> {
		const ids = new Set<string>();
		for (const principal of readApproved()) {
			const id = approvedClientId(principal);
			if (id !== undefined) {
				ids.add(id);
			}
		}
		return ids;
	}

	public revokeClient(clientId: string, activePrincipal?: string): void {
		if (activePrincipal !== undefined) {
			this.denied.add(activePrincipal);
		}
		const approved = readApproved().filter(principal => {
			if (approvedClientId(principal) !== clientId) {
				return true;
			}
			this.denied.add(principal);
			return false;
		});
		writeStore(APPROVED_KEY, JSON.stringify(approved));
	}

	public approve(clientId: string, remember: boolean): void {
		if (!remember) {
			return;
		}
		const next = [clientId, ...readApproved().filter(id => id !== clientId)].slice(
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
		const next = readApproved().filter(id => id !== clientId);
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
