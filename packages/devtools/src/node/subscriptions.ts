/**
 * Server-side scoping for embedded panels: a session that subscribed to a
 * single client id only ever receives that client's traffic. Sessions are
 * keyed by their RPC session meta object, the same identity the devframe
 * broadcast `filter` compares (`client.$meta === session.meta`). Weak
 * keys let disconnects release bindings without evicting live scopes.
 */
export class EmbeddedSubscriptions {
	private readonly subs = new WeakMap<object, string | null>();

	/** `null` opts the session into the standalone panel. */
	public bind(meta: object, clientId: string | null): boolean {
		if (this.subs.has(meta)) {
			return this.subs.get(meta) === clientId;
		}
		this.subs.set(meta, clientId);
		return true;
	}

	public scopeOf(meta: object | undefined): string | undefined {
		return meta === undefined ? undefined : (this.subs.get(meta) ?? undefined);
	}

	public has(meta: object | undefined): boolean {
		return meta !== undefined && this.subs.has(meta);
	}

	public receives(meta: object, clientId: string | null): boolean {
		return this.subs.get(meta) === clientId;
	}
}

/** Splits a mixed-client batch into per-client groups. */
export function groupByClient<T extends { clientId: string }>(items: T[]): Map<string, T[]> {
	const groups = new Map<string, T[]>();
	for (const item of items) {
		const group = groups.get(item.clientId);
		if (group === undefined) {
			groups.set(item.clientId, [item]);
		} else {
			group.push(item);
		}
	}
	return groups;
}
