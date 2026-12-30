import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import { useI18n } from "../i18n.tsx";
import { copyText } from "../lib/clipboard.ts";
import { IconButton } from "./IconButton.tsx";
import { CheckIcon, CopyIcon, CrossIcon } from "./icons.tsx";

export interface CopyButtonProps {
	"data-testid"?: string;
	/** Build large snapshots only on click. */
	text: string | (() => string);
	/** Accessible name and hover hint. It names what is copied, so a
	 * caller handing over unmasked values says so here. */
	label: string;
	size?: "sm" | "md";
	disabled?: boolean;
	className?: string;
}

/**
 * An icon-only copy action for dense rows and cards: puts `text` on the
 * clipboard verbatim and swaps the glyph for a check for a beat.
 */
export function CopyButton({
	text,
	label,
	className,
	size = "sm",
	disabled,
	"data-testid": testId,
}: CopyButtonProps) {
	const { t } = useI18n();
	const [result, setResult] = useState<"copied" | "failed">();
	const resetTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const iconSize = size === "md" ? 14 : 13;

	// the "copied" flash outlives the component's unmount otherwise
	useEffect(() => () => clearTimeout(resetTimer.current), []);

	const copy = async (event: MouseEvent) => {
		// the same contract as the ignore action next to it: a click on a
		// row's action never reaches the row's toggle
		event.stopPropagation();
		try {
			const ok = await copyText(typeof text === "function" ? text() : text);
			setResult(ok ? "copied" : "failed");
		} catch {
			setResult("failed");
		}
		clearTimeout(resetTimer.current);
		resetTimer.current = setTimeout(() => setResult(undefined), 1600);
	};

	const Icon = result === "copied" ? CheckIcon : result === "failed" ? CrossIcon : CopyIcon;
	return (
		<IconButton
			data-testid={testId}
			size={size}
			label={result === "failed" ? t.copyError : label}
			disabled={disabled}
			onClick={event => void copy(event)}
			className={className}
		>
			<Icon
				width={iconSize}
				height={iconSize}
				className={result === "failed" ? "text-red-500" : undefined}
			/>
		</IconButton>
	);
}
