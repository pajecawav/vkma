import { useLayoutEffect, useRef, useState, type ClipboardEvent } from "react";
import type { Call } from "./sandbox-call.ts";

export function useCallPaste(draft: object, apply: (call: Call) => void) {
	const [failedDraft, setFailedDraft] = useState<object>();
	const generation = useRef(0);
	const current = useRef<object | undefined>(draft);
	useLayoutEffect(() => {
		current.current = draft;
		return () => {
			current.current = undefined;
		};
	}, [draft]);
	function onPaste(event: ClipboardEvent) {
		const source = event.clipboardData.getData("text/plain");
		if (!/^\s*(?:await\s+)?bridge\s*\.\s*send\s*\(/.test(source)) {
			return;
		}
		event.preventDefault();
		const id = ++generation.current;
		void import("./import-call.ts")
			.then(({ importCall }) => {
				if (id === generation.current && current.current === draft) {
					apply(importCall(source));
					setFailedDraft(undefined);
				}
			})
			.catch(() => {
				if (id === generation.current && current.current === draft) {
					setFailedDraft(draft);
				}
			});
	}
	return { onPaste, invalidPaste: failedDraft === draft };
}
