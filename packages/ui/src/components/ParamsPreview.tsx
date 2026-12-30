import { redactPayload } from "@vkma.dev/protocol";
import { useState, type ReactNode } from "react";
import styles from "./ParamsEditor.module.css";

/** Switching targets updates the preview in place. Replacing the request
 * (paste, preset, replay, remote draft) returns to editing. */
export function useParamsPreview(name: string, text: string, available: boolean) {
	const [shown, setShown] = useState<{ name: string; text: string }>();
	if (shown && (!available || shown.name !== name || shown.text !== text)) {
		setShown(undefined);
	}
	return {
		available,
		active: available && !!shown,
		toggle: (preview: boolean) => setShown(preview ? { name, text } : undefined),
	};
}

// Launch substitutions only change scalar values, never keys or structure.
// Mask both roots before comparing; the session token is never passed in.
function previewLines(original: unknown, resolved: unknown) {
	const json = (value: unknown) => JSON.stringify(redactPayload(value, "clipboard"), null, 2);
	const after = json(resolved);
	if (original === resolved || after.length > 100_000) {
		return after;
	}
	const before = json(original).split("\n");
	const result: ReactNode[] = [];
	for (const [index, line] of after.split("\n").entries()) {
		if (index) {
			result.push("\n");
		}
		if (line !== before[index]) {
			const prefix = line.match(/^\s*(?:"(?:[^"\\]|\\.)*": )?/)?.[0] ?? "";
			const comma = line.endsWith(",") ? "," : "";
			result.push(
				prefix,
				<mark key={index}>{line.slice(prefix.length, line.length - comma.length)}</mark>,
				comma,
			);
		} else {
			result.push(line);
		}
	}
	return result;
}

export function ParamsPreview({
	original,
	resolved,
	ru = false,
}: {
	original: Record<string, unknown>;
	resolved: Record<string, unknown>;
	ru?: boolean;
}) {
	return (
		<div className={styles.editor}>
			<pre
				className={styles.preview}
				tabIndex={0}
				data-testid="parameter-preview"
				aria-label={ru ? "Предпросмотр параметров" : "Parameter preview"}
			>
				{previewLines(original, resolved)}
			</pre>
			<span className={styles.fields}>
				{ru
					? "Только просмотр. Секретные данные скрыты."
					: "Read only. Sensitive data is masked."}
			</span>
		</div>
	);
}
