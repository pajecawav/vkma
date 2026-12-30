import {
	Button,
	CopyInput,
	Modal,
	RefreshIcon,
	StatusLine,
	Switch,
	WarningIcon,
} from "@vkma.dev/ui";
import { sandboxAppId } from "@vkma.dev/ui/sandbox-call";
import { useState } from "react";
import type { InspectConnection } from "./connection.ts";

/**
 * The setup sheet: everything a developer needs to point a mini app at
 * this panel, the script snippet (the ONLY reliable injection on a
 * phone's VK webview), the console variant for quick desktop checks,
 * the gate toggle and the id lifecycle (Rotate).
 */
export function SetupPanel({
	connection,
	open,
	onOpenChange,
}: {
	connection: InspectConnection;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const [trace, setTrace] = useState(false);
	const scriptUrl =
		trace && connection.scriptUrl.includes("?")
			? `${connection.scriptUrl}&initiator=1`
			: connection.scriptUrl;
	const snippet = `<script src="${scriptUrl}"></script>`;
	const importLine = `import("${scriptUrl}")`;
	const [appId, setAppId] = useState(sandboxAppId);
	const fragment = connection.scriptUrl.split("?")[1];

	return (
		<Modal open={open} onOpenChange={onOpenChange} title="Connect a mini app">
			<div className="flex flex-col gap-5 px-5 py-4">
				<StatusLine
					status={connection.status}
					label={
						connection.status === "connected"
							? "Signaling online"
							: connection.status === "connecting"
								? "Connecting to signaling…"
								: "Signaling error"
					}
					extra="· WebRTC direct, no relays"
					title="Peer-to-peer: STUN only, no TURN relay exists in the config"
				/>

				<div className="flex items-center justify-between gap-3">
					<div>
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							Capture call stacks
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">
							Include script paths and function names in Timeline. Copy the updated
							script tag or console import and reload the app.
						</p>
					</div>
					<Switch
						checked={trace}
						onCheckedChange={setTrace}
						ariaLabel="Capture call stacks"
					/>
				</div>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						In the mini app page — first in{" "}
						<code className="font-mono">&lt;head&gt;</code>
					</h3>
					<p className="text-xs leading-relaxed text-neutral-500">
						The tag must load BEFORE the app bundle: vk-bridge freezes its transport
						references at import, and the inspector wraps the native bridge first. Works
						on the phone (VK webview), in iframes and in production builds.
					</p>
					<CopyInput value={snippet} ariaLabel="Script tag snippet" />
				</section>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						Or from the console
					</h3>
					<p className="text-xs leading-relaxed text-neutral-500">
						For a quick look on a page you already have open (your own page — vk.com's
						CSP may block console imports). Loaded late, it sees less: only bridge
						methods that already exist.
					</p>
					<CopyInput value={importLine} ariaLabel="Console import snippet" />
				</section>

				{fragment && (
					<section className="flex flex-col gap-2">
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							Open Sandbox
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">
							Use the default Sandbox or enter the ID of another mini app serving
							sandbox.vkma.dev. Only open this link on your own devices.
						</p>
						<input
							className="h-8 rounded-md border border-neutral-200 bg-white px-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-800"
							aria-label="Sandbox app ID"
							placeholder="App ID"
							inputMode="numeric"
							value={appId}
							onChange={event => setAppId(event.target.value.replace(/\D/g, ""))}
						/>
						{appId && (
							<CopyInput
								value={`https://vk.ru/app${appId}#${fragment}`}
								ariaLabel="Sandbox link"
							/>
						)}
					</section>
				)}

				<section className="flex flex-col gap-2">
					<div className="flex items-center justify-between gap-3">
						<div>
							<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
								Require approval
							</h3>
							<p className="text-xs text-neutral-500">
								New pages park until you allow them.
							</p>
						</div>
						<Switch
							checked={connection.gateEnabled}
							onCheckedChange={connection.setGateEnabled}
							ariaLabel="Toggle the approval gate"
						/>
					</div>
					<p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
						<WarningIcon />
						<span>
							The id in the snippet is the access key. The signaling broker hands a
							stopped id to whoever registers it first, so a page that learned the id
							can keep answering its connections while this panel is closed. Paste the
							snippet only on pages you trust — and rotate the id below after one you
							didn't.
						</span>
					</p>
				</section>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						Id
					</h3>
					<div className="flex items-center gap-2">
						<code className="min-w-0 flex-1 truncate rounded-md bg-neutral-100 px-2.5 py-1.5 font-mono text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
							{connection.peerId ?? "settling…"}
						</code>
						{/* No tooltip: the paragraph below already explains what
						    rotating does, since it would only repeat it. */}
						<Button variant="outline" size="md" onClick={connection.rotate}>
							<RefreshIcon />
							Rotate
						</Button>
					</div>
					<p className="text-[11px] leading-relaxed text-neutral-500">
						Rotating also frees an id the signaling server refuses to hand back (a
						hijack or a stale registration). Pages already holding the old snippet keep
						retrying a dead id until you update it.
					</p>
					<div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
						<div>
							<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
								Keep this id across tabs
							</h3>
							<p className="text-xs text-neutral-500">
								Pinned: new tabs of this panel answer the same id — earlier snippets
								keep working. Unpinned: the id lives in this tab only, a fresh tab
								mints a fresh one.
							</p>
						</div>
						<Switch
							checked={connection.pinned}
							onCheckedChange={connection.setPinned}
							ariaLabel="Keep this id across tabs"
							tooltip="Pin the id to this origin — snippets survive tab restarts; a leaked id lives longer too"
						/>
					</div>
				</section>
			</div>
		</Modal>
	);
}
