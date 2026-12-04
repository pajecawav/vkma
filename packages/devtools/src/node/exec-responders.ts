/**
 * Which RPC session registered a client (the session meta the hello
 * arrived from). A private resume key lets the same collector reclaim
 * its registration after reconnecting or reloading.
 */
export class ExecResponders {
	readonly #byClient = new Map<string, { meta: object; resumeKey: string }>();

	public bind(meta: object, clientId: string, resumeKey: string): boolean {
		const incumbent = this.#byClient.get(clientId);
		if (incumbent !== undefined && incumbent.resumeKey !== resumeKey) {
			return false;
		}
		this.#byClient.set(clientId, { meta, resumeKey });
		return true;
	}

	/** The owner a pending execute is bound to (undefined = nobody has
	 * registered the client; results will not settle, by design). */
	public responderOf(clientId: string): object | undefined {
		return this.#byClient.get(clientId)?.meta;
	}

	/** Drop bindings for clients that left the registry (bounded map). */
	public prune(has: (clientId: string) => boolean): void {
		// Map iteration tolerates deleting the current key: no copy needed
		for (const id of this.#byClient.keys()) {
			if (!has(id)) {
				this.#byClient.delete(id);
			}
		}
	}
}
