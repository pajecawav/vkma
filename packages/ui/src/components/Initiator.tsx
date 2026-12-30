import type { CallFrame } from "@vkma.dev/protocol";
import { useState } from "react";
import { ChevronIcon } from "./icons.tsx";
import { Tooltip } from "./Tooltip.tsx";

// Bundled dependencies often have no source map in the dev server's graph.
// Classify by provenance rather than a list of framework or function names.
function ignored(frame: CallFrame) {
	return frame.ignored ?? /(?:^|\/)(?:node_modules|\.vite\/deps|@vite)(?:\/|$)/.test(frame.file);
}

function Location({ frame }: { frame: CallFrame }) {
	const [failed, setFailed] = useState(false);
	const { editor, file, line, column, library } = frame;
	const label = `${file}:${line}:${column}`;
	const open = async () => {
		if (!editor) {
			return;
		}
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
	const link = editor
		? "underline decoration-neutral-400 underline-offset-2 group-hover:decoration-current"
		: "";
	const location = (
		<>
			{library && (
				<span className="mr-1.5 shrink-[999] truncate font-sans text-neutral-500 dark:text-neutral-400">
					{library}
				</span>
			)}
			<span className={`truncate ${link}`}>{file.split("/").at(-1) || "/"}</span>
			<span className={`shrink-0 ${link}`}>
				:{line}:{column}
			</span>
		</>
	);
	return (
		<>
			<Tooltip content={label} className="break-all font-mono">
				{editor ? (
					<button
						type="button"
						aria-label={`Open ${label} in editor`}
						onClick={() => void open()}
						className="group flex min-w-0 items-baseline py-1.5 font-mono"
					>
						{location}
					</button>
				) : (
					<code className="flex min-w-0 items-baseline py-1.5">{location}</code>
				)}
			</Tooltip>
			{failed && (
				<span role="alert" className="text-red-600 dark:text-red-400">
					Couldn’t reach the editor
				</span>
			)}
		</>
	);
}

export function Initiator({ frames }: { frames: CallFrame[] }) {
	const [expanded, setExpanded] = useState(false);
	const [showIgnored, setShowIgnored] = useState(false);
	const visible = frames.filter(frame => !ignored(frame));
	const first = visible[0];
	const hidden = frames.length - visible.length;
	const expandable = !first || frames.length > 1;
	const title = first ? "Initiator" : `Dependency stack (${hidden})`;
	if (!frames.length) {
		return null;
	}
	return (
		<div className="mb-1 max-w-sm text-xs text-neutral-800 dark:text-neutral-200">
			<div className="flex min-h-7 items-baseline gap-2">
				{expandable ? (
					<button
						type="button"
						aria-expanded={expanded}
						onClick={() => setExpanded(value => !value)}
						className="flex shrink-0 items-baseline gap-1 py-1.5 text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
					>
						<ChevronIcon
							width={12}
							height={12}
							className={`self-center ${expanded ? "rotate-90" : ""}`}
						/>
						{title}
					</button>
				) : (
					<span className="text-neutral-500 dark:text-neutral-400">{title}</span>
				)}
				{!expanded && first && <Location frame={first} />}
				{!expandable && first?.name && (
					<Tooltip content={first.name} className="break-all font-mono">
						<code className="truncate text-neutral-500 dark:text-neutral-400">
							{first.name}
						</code>
					</Tooltip>
				)}
			</div>
			{expanded && (
				<div className="pl-4">
					<ol>
						{frames.map((frame, index) => {
							const muted = ignored(frame);
							if (muted && first && !showIgnored) {
								return null;
							}
							// The stack is immutable and recursion repeats the same location.
							return (
								<li
									// oxlint-disable-next-line react/no-array-index-key
									key={index}
									className={`flex min-h-7 items-baseline justify-between gap-2 ${muted ? "text-neutral-500 dark:text-neutral-400" : ""}`}
								>
									<Tooltip content={frame.name} className="break-all font-mono">
										<code className="max-w-[45%] truncate">
											{frame.name ?? "(anonymous)"}
										</code>
									</Tooltip>
									<Location frame={frame} />
								</li>
							);
						})}
					</ol>
					{first && hidden > 0 && (
						<button
							type="button"
							aria-expanded={showIgnored}
							onClick={() => setShowIgnored(value => !value)}
							className="min-h-7 text-neutral-500 underline-offset-2 hover:underline dark:text-neutral-400"
						>
							{showIgnored ? "Hide" : "Show"} {hidden} ignored{" "}
							{hidden === 1 ? "frame" : "frames"}
						</button>
					)}
				</div>
			)}
		</div>
	);
}
