import type { CallFrame } from "@vkma.dev/protocol";
import { useState } from "react";
import { useI18n } from "../i18n.tsx";
import { ChevronIcon } from "./icons.tsx";

function Location({ frame }: { frame: CallFrame }) {
	const { t } = useI18n();
	const [failed, setFailed] = useState(false);
	const { editor, file, line, column } = frame;
	const label = `${file}:${line}:${column}`;
	if (!editor) {
		return <code className="break-all">{label}</code>;
	}
	const open = async () => {
		setFailed(false);
		try {
			const target = encodeURIComponent(`${editor.file}:${line}:${column}`);
			const response = await fetch(`${editor.base}__open-in-editor?file=${target}`, {
				mode: "same-origin",
			});
			setFailed(!response.ok);
		} catch {
			setFailed(true);
		}
	};
	return (
		<>
			<button
				type="button"
				aria-label={t.openEditor(label)}
				onClick={() => void open()}
				className="min-h-7 text-left font-mono break-all underline decoration-neutral-400 underline-offset-2 hover:decoration-current"
			>
				{label}
			</button>
			{failed && (
				<span role="alert" className="text-red-600 dark:text-red-400">
					{t.editorError}
				</span>
			)}
		</>
	);
}

export function Initiator({ frames }: { frames: CallFrame[] }) {
	const { t } = useI18n();
	const [first] = frames;
	if (!first) {
		return null;
	}
	return (
		<div className="mb-1 text-xs text-neutral-800 dark:text-neutral-200">
			<div className="flex min-h-7 flex-wrap items-center gap-x-2">
				<span className="text-neutral-500 dark:text-neutral-400">{t.initiator}</span>
				<Location frame={first} />
				{frames.length === 1 && first.name && (
					<code className="break-all">{first.name}</code>
				)}
			</div>
			{frames.length > 1 && (
				<details className="group">
					<summary className="flex min-h-7 w-fit cursor-pointer list-none items-center gap-1 text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100">
						<ChevronIcon width={12} height={12} className="group-open:rotate-90" />
						{t.callStack} ({frames.length})
					</summary>
					<ol className="mb-1 pl-4">
						{frames.map((frame, index) => (
							// A captured stack is immutable and recursion repeats the same location.
							// oxlint-disable-next-line react/no-array-index-key
							<li key={index} className="flex min-h-7 flex-wrap items-center gap-x-2">
								{frame.name && (
									<code className="break-all text-neutral-500 dark:text-neutral-400">
										{frame.name}
									</code>
								)}
								<Location frame={frame} />
							</li>
						))}
					</ol>
				</details>
			)}
		</div>
	);
}
