import {
	Button,
	CopyInput,
	Modal,
	LanguageSwitch,
	RefreshIcon,
	StatusLine,
	Switch,
	WarningIcon,
} from "@vkma.dev/ui";
import { sandboxAppId } from "@vkma.dev/ui/sandbox-call";
import { useState } from "react";
import type { InspectConnection } from "./connection.ts";
import { useMessages } from "./messages.ts";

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
	const t = useMessages();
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
		<Modal open={open} onOpenChange={onOpenChange} actions={<LanguageSwitch />} title={t.title}>
			<div className="flex flex-col gap-5 px-5 py-4">
				<StatusLine
					status={connection.status}
					label={
						connection.status === "connected"
							? t.online
							: connection.status === "connecting"
								? t.connecting
								: t.error
					}
					extra={<span className="hidden sm:inline">{t.direct}</span>}
					title={t.directHint}
				/>

				<div className="flex items-center justify-between gap-3">
					<div>
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							{t.captureStacks}
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">
							{t.captureStacksHint}
						</p>
					</div>
					<Switch
						checked={trace}
						onCheckedChange={setTrace}
						ariaLabel={t.captureStacks}
					/>
				</div>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						{t.script} <code className="font-mono">&lt;head&gt;</code>
					</h3>
					<p className="text-xs leading-relaxed text-neutral-500">{t.scriptHint}</p>
					<CopyInput value={snippet} ariaLabel={t.snippet} />
				</section>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						{t.console}
					</h3>
					<p className="text-xs leading-relaxed text-neutral-500">{t.consoleHint}</p>
					<CopyInput value={importLine} ariaLabel={t.importLine} />
				</section>

				{fragment && (
					<section className="flex flex-col gap-2">
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							{t.sandbox}
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">{t.sandboxHint}</p>
						<input
							className="h-8 rounded-md border border-neutral-200 bg-white px-2.5 text-xs dark:border-neutral-700 dark:bg-neutral-800"
							aria-label={t.sandboxId}
							placeholder={t.appId}
							inputMode="numeric"
							value={appId}
							onChange={event => setAppId(event.target.value.replace(/\D/g, ""))}
						/>
						{appId && (
							<CopyInput
								value={`https://vk.ru/app${appId}#${fragment}`}
								ariaLabel={t.link}
							/>
						)}
					</section>
				)}

				<section className="flex flex-col gap-2">
					<div className="flex items-center justify-between gap-3">
						<div>
							<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
								{t.approval}
							</h3>
							<p className="text-xs text-neutral-500">{t.approvalHint}</p>
						</div>
						<Switch
							checked={connection.gateEnabled}
							onCheckedChange={connection.setGateEnabled}
							ariaLabel={t.approval}
						/>
					</div>
					<p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
						<WarningIcon className="shrink-0" />
						<span>{t.warning}</span>
					</p>
				</section>

				<section className="flex flex-col gap-2">
					<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
						{t.id}
					</h3>
					<div className="flex items-center gap-2">
						<code className="min-w-0 flex-1 truncate rounded-md bg-neutral-100 px-2.5 py-1.5 font-mono text-[11px] text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400">
							{connection.peerId ?? t.settling}
						</code>
						{/* No tooltip: the paragraph below already explains what
						    rotating does, since it would only repeat it. */}
						<Button variant="outline" size="md" onClick={connection.rotate}>
							<RefreshIcon />
							{t.rotate}
						</Button>
					</div>
					<p className="text-[11px] leading-relaxed text-neutral-500">{t.rotateHint}</p>
					<div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
						<div>
							<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
								{t.pin}
							</h3>
							<p className="text-xs text-neutral-500">{t.pinHint}</p>
						</div>
						<Switch
							checked={connection.pinned}
							onCheckedChange={connection.setPinned}
							ariaLabel={t.pin}
							tooltip={t.pinTooltip}
						/>
					</div>
				</section>
			</div>
		</Modal>
	);
}
