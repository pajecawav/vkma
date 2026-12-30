import {
	Button,
	ClientDot,
	CopyInput,
	Modal,
	LanguageSwitch,
	RefreshIcon,
	StatusLine,
	Switch,
	Tooltip,
	WarningIcon,
	platformLabel,
	shortId,
	useI18n,
} from "@vkma.dev/ui";
import { sandboxAppId } from "@vkma.dev/ui/sandbox-call";
import { useState, type ReactNode } from "react";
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
	start,
	notices,
	open,
	onOpenChange,
}: {
	connection: InspectConnection;
	start: boolean;
	notices: ReactNode;
	open: boolean;
	onOpenChange: (open: boolean) => void;
}) {
	const t = useMessages();
	const [trace, setTrace] = useState(false);
	const [method, setMethod] = useState<"scriptTab" | "consoleTab" | "sandbox">("scriptTab");
	const scriptUrl =
		trace && connection.scriptUrl.includes("?")
			? `${connection.scriptUrl}&initiator=1`
			: connection.scriptUrl;
	const snippet = `<script src="${scriptUrl}"></script>`;
	const importLine = `import("${scriptUrl}")`;
	const [appId, setAppId] = useState(sandboxAppId);
	const fragment = connection.scriptUrl.split("?")[1];

	const contents = (
		<>
			{notices}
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

				<div className="flex flex-wrap gap-1" role="group" aria-label={t.title}>
					{(["scriptTab", "consoleTab", "sandbox"] as const).map(item => (
						<Button
							key={item}
							variant={method === item ? "solid" : "ghost"}
							aria-pressed={method === item}
							onClick={() => setMethod(item)}
						>
							{item === "sandbox" ? "Sandbox" : t[item]}
						</Button>
					))}
				</div>
				{!fragment ? (
					<p className="text-xs">{t.settling}</p>
				) : method === "scriptTab" ? (
					<section className="flex flex-col gap-2">
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							{t.script} <code className="font-mono">&lt;head&gt;</code>
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">{t.scriptHint}</p>
						<CopyInput value={snippet} ariaLabel={t.snippet} />
					</section>
				) : method === "consoleTab" ? (
					<section className="flex flex-col gap-2">
						<h3 className="text-xs font-semibold text-neutral-900 dark:text-neutral-100">
							{t.console}
						</h3>
						<p className="text-xs leading-relaxed text-neutral-500">{t.consoleHint}</p>
						<CopyInput value={importLine} ariaLabel={t.importLine} />
					</section>
				) : (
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
				{method !== "sandbox" && (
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
				)}
				<p className="flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-[11px] leading-relaxed text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
					<WarningIcon className="shrink-0" />
					<span>{t.warning}</span>
				</p>
				<details className="border-t border-neutral-200 pt-3 dark:border-neutral-800">
					<summary className="cursor-pointer text-xs font-semibold">{t.settings}</summary>
					<div className="mt-4 flex flex-col gap-4">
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
							<TrustedClients connection={connection} />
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
							<p className="text-[11px] leading-relaxed text-neutral-500">
								{t.rotateHint}
							</p>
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
				</details>
			</div>
		</>
	);
	if (start) {
		return (
			<main className="scroll-area min-h-0 flex-1 overflow-y-auto">
				<div className="mx-auto max-w-xl py-5 sm:py-12">
					<header className="px-5">
						<h1 className="text-lg font-semibold">{t.title}</h1>
					</header>
					{contents}
				</div>
			</main>
		);
	}
	return (
		<Modal open={open} onOpenChange={onOpenChange} actions={<LanguageSwitch />} title={t.title}>
			{contents}
		</Modal>
	);
}

function TrustedClients({ connection }: { connection: InspectConnection }) {
	const { locale } = useI18n();
	const t = useMessages();
	const { trusted } = connection;
	const [confirm, setConfirm] = useState<{ clientId?: string }>();
	const selected = confirm?.clientId;
	return (
		<details
			className="border-y border-neutral-200 py-2 text-xs dark:border-neutral-800"
			onToggle={event => {
				if (!event.currentTarget.open) {
					setConfirm(undefined);
				}
			}}
		>
			<summary className="cursor-pointer py-1 font-semibold">
				{t.trusted}{" "}
				<span className="ml-1 font-normal text-neutral-500">{trusted.length}</span>
			</summary>
			{!trusted.length ? (
				<p className="py-2 text-neutral-500">{t.noTrusted}</p>
			) : (
				<>
					<ul className="scroll-area max-h-60 divide-y divide-neutral-200 overflow-y-auto dark:divide-neutral-800">
						{trusted.map(({ clientId, host, platform, appId, connected }) => (
							<li className="flex items-center gap-2 py-2" key={clientId}>
								<ClientDot clientId={clientId} />
								<div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
									<strong className="font-medium">
										{host || (appId ? t.app(appId) : <code>{clientId}</code>)}
									</strong>
									<div className="flex flex-wrap items-center gap-1.5 text-[11px] text-neutral-600 dark:text-neutral-400">
										{platform && platformLabel(platform, locale)}
										{appId && host && <span>{t.app(appId)}</span>}
										{(host || appId) && (
											<Tooltip content={clientId} variant="code">
												<code>{shortId(clientId)}</code>
											</Tooltip>
										)}
										{connected && (
											<span className="text-emerald-700 dark:text-emerald-400">
												{t.live}
											</span>
										)}
									</div>
								</div>
								<Button onClick={() => setConfirm({ clientId })}>{t.revoke}</Button>
							</li>
						))}
					</ul>
					{confirm && (!selected || trusted.some(c => c.clientId === selected)) ? (
						<div className="mt-2" role="status">
							<strong>
								{selected ? t.confirmRevoke(shortId(selected)) : t.confirmAll}
							</strong>
							<p className="my-2 text-neutral-600 dark:text-neutral-400">
								{t.revokeHint}
							</p>
							<div className="flex justify-end gap-2">
								<Button onClick={() => setConfirm(undefined)}>{t.cancel}</Button>
								<button
									type="button"
									className="rounded-md border border-red-500/50 px-2 text-red-700 dark:text-red-400"
									onClick={() => {
										connection.revokeTrusted(selected);
										setConfirm(undefined);
									}}
								>
									{selected ? t.revoke : t.resetAll}
								</button>
							</div>
						</div>
					) : (
						<div className="flex flex-wrap items-center justify-between gap-2">
							<span className="text-neutral-600 dark:text-neutral-400">
								{t.automatic}
							</span>
							<button
								type="button"
								className="min-h-7 text-red-700 dark:text-red-400"
								onClick={() => setConfirm({})}
							>
								{t.resetAll}
							</button>
						</div>
					)}
				</>
			)}
		</details>
	);
}
