/** Both endpoints derive this independently from the negotiated DTLS certificates. */
export function channelBinding(
	connection:
		| Pick<RTCPeerConnection, "currentLocalDescription" | "currentRemoteDescription">
		| undefined,
	role: "inspector" | "panel",
): string | undefined {
	const local = fingerprint(connection?.currentLocalDescription?.sdp);
	const remote = fingerprint(connection?.currentRemoteDescription?.sdp);
	if (local === undefined || remote === undefined) {
		return undefined;
	}
	return role === "inspector" ? `${local}:${remote}` : `${remote}:${local}`;
}

function fingerprint(sdp: string | undefined): string | undefined {
	const values = new Set(
		[
			...(sdp ?? "").matchAll(
				/^a=fingerprint:sha-256 ((?:[0-9a-f]{2}:){31}[0-9a-f]{2})\r?$/gim,
			),
		].map(match => match[1]?.toLowerCase().replaceAll(":", "")),
	);
	return values.size === 1 ? values.values().next().value : undefined;
}

export function challengeTranscript(binding: string, nonce: string): string {
	return `vkma-inspect:panel-proof:${binding}:${nonce}`;
}
