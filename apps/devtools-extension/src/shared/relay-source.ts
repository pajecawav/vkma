/** Both worlds post to their own window, including frames with opaque origins. */
export function isRelaySource(event: Pick<MessageEvent, "source" | "origin">): boolean {
	return event.source === window && event.origin === window.origin;
}
