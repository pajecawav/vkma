/**
 * Which client a sniffed app → host envelope belongs to.
 *
 * The sender itself has to be a known mini app frame: the origin the
 * browser put on the message must be one a collector said hello from. An
 * envelope from any other origin is a relay (an adapter passing the app's
 * envelopes on up to the top window) or a frame with no collector, and in
 * both cases the original is not that message: the app's own parent
 * reported it already. Dropping those is also what keeps ads and service
 * iframes out of the timeline.
 *
 * The frame id only refines a known origin: several frames of one app
 * share it, and the id the host assigned over VKWebAppSettings tells
 * them apart.
 */
export class EnvelopeAttributor {
	private readonly clients = new Map<string, { webFrameId?: string; origin: string }>();

	/** A collector said hello: this frame id (when the host assigned one)
	 * and this origin are its client's. */
	public register(clientId: string, webFrameId: string | undefined, origin: string): void {
		this.clients.delete(clientId);
		this.clients.set(clientId, { webFrameId, origin });
	}

	public prune(hasClient: (id: string) => boolean): void {
		for (const id of this.clients.keys()) {
			if (!hasClient(id)) {
				this.clients.delete(id);
			}
		}
	}

	public attribute(webFrameId: string | undefined, origin: string): string | undefined {
		let fallback: string | undefined;
		let match: string | undefined;
		let knownFrameId = false;
		for (const [clientId, client] of this.clients) {
			const sameFrame = webFrameId !== undefined && client.webFrameId === webFrameId;
			knownFrameId ||= sameFrame;
			if (client.origin === origin) {
				fallback = clientId;
				if (sameFrame) {
					match = clientId;
				}
			}
		}
		return knownFrameId ? match : fallback;
	}
}
