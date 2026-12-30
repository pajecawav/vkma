import { catalogue, stubs } from "@vkma.dev/bridge-schema/catalogue";
import type { CaptureMode, ClientStatus } from "@vkma.dev/protocol";
import {
	Button,
	Clients,
	ClientDot,
	Execute,
	GlobeIcon,
	Rail,
	Timeline,
	useRequestReplay,
	TopBar,
	useI18n,
	type Section,
} from "@vkma.dev/ui";
import { platformLabel, shortId } from "@vkma.dev/ui";
import { useEffect, useState } from "react";
import type { InspectRuntime } from "../host/runtime.ts";
import { useInspect, type InspectConnection } from "./connection.ts";
import { useIgnoredEventsSettings } from "./ignored-events.ts";
import { useMessages } from "./messages.ts";
import { SetupPanel } from "./SetupPanel.tsx";

const SECTION_KEY = "vkma:inspect:section";

function savedSection(): Section | undefined {
	try {
		const section = sessionStorage.getItem(SECTION_KEY);
		return section === "timeline" || section === "clients" || section === "execute"
			? section
			: undefined;
	} catch {
		return undefined;
	}
}

// Sorted once at module scope, the catalogue is frozen data.
const SUGGESTED_EVENTS = Object.keys(catalogue.props).toSorted((a, b) => a.localeCompare(b));

// The ignore editor suggests every catalogue name: methods + receive events.
const IGNORE_SUGGESTIONS = [
	...Object.keys(catalogue.props),
	...Object.keys(catalogue.receive),
].toSorted((a, b) => a.localeCompare(b));

export function App({ runtime }: { runtime: InspectRuntime }) {
	const t = useMessages();
	const connection = useInspect(runtime);
	const [setupOpen, setSetupOpen] = useState(false);
	const [section, setSection] = useState(savedSection);
	if (!section && connection.clients.length) {
		setSection("timeline");
	}
	useEffect(() => {
		if (section) {
			try {
				sessionStorage.setItem(SECTION_KEY, section);
			} catch {
				// The in-memory flag still survives disconnects.
			}
		}
	}, [section]);
	const notices = <ConnectionNotices connection={connection} />;

	return (
		<div className="flex h-dvh flex-col">
			<TopBar
				status={connection.status}
				onReconnect={connection.reconnect}
				capture={captureOf(connection.clients)}
				actions={
					!section ? (
						<Button onClick={() => setSection("timeline")}>{t.openTimeline}</Button>
					) : (
						<Button variant="outline" size="sm" onClick={() => setSetupOpen(true)}>
							<GlobeIcon className="@max-sm:hidden" />
							{t.connect}
						</Button>
					)
				}
			/>
			{section && !setupOpen && notices}
			{section && (
				<Sections section={section} setSection={setSection} connection={connection} />
			)}
			<SetupPanel
				connection={connection}
				start={!section}
				open={setupOpen}
				onOpenChange={setSetupOpen}
				notices={notices}
			/>
		</div>
	);
}

function ConnectionNotices({ connection }: { connection: InspectConnection }) {
	const t = useMessages();
	if (!connection.approvals.length && connection.status !== "error") {
		return null;
	}
	return (
		<div
			className="scroll-area sticky top-0 z-10 flex max-h-[42dvh] shrink-0 flex-col gap-2 overflow-y-auto border-b border-neutral-200 bg-neutral-50 px-4 py-2.5 dark:border-neutral-800 dark:bg-neutral-900"
			aria-live="polite"
		>
			{connection.status === "error" && (
				<p className="text-xs leading-relaxed text-red-600 dark:text-red-400">
					{connection.lastError ?? t.signalingError}{" "}
					<button
						type="button"
						onClick={connection.reconnect}
						className="font-medium underline underline-offset-2"
					>
						{t.retry}
					</button>
				</p>
			)}
			{connection.approvals.map(request => (
				<ApprovalCard
					key={request.requestId}
					request={request}
					onApprove={connection.approve}
					onDeny={connection.deny}
				/>
			))}
		</div>
	);
}

/** One pending connection: the gate parks it until the human answers. */
function ApprovalCard({
	request,
	onApprove,
	onDeny,
}: {
	request: InspectConnection["approvals"][number];
	onApprove: (requestId: string, remember: boolean) => void;
	onDeny: (requestId: string) => void;
}) {
	const t = useMessages();
	const { locale } = useI18n();
	const info = request.info;
	const host = safeHost(info.url);
	return (
		<div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
			<ClientDot clientId={info.clientId} />
			<span className="min-w-0 break-all text-xs font-medium text-neutral-900 dark:text-neutral-100">
				{info.appId ? t.app(info.appId) : t.unknown}
				{host ? <span className="font-normal text-neutral-400"> · {host}</span> : null}
			</span>
			<span className="text-[11px] text-neutral-500">
				{platformLabel(info.platform, locale)} · {shortId(info.clientId)}
			</span>
			<span className="ml-auto flex flex-wrap justify-end items-center gap-1.5">
				<Button variant="ghost" size="sm" onClick={() => onDeny(request.requestId)}>
					{t.deny}
				</Button>
				<Button
					variant="outline"
					size="sm"
					onClick={() => onApprove(request.requestId, true)}
				>
					{t.always}
				</Button>
				<Button
					variant="solid"
					size="sm"
					onClick={() => onApprove(request.requestId, false)}
				>
					{t.allow}
				</Button>
			</span>
		</div>
	);
}

function safeHost(url: string): string | undefined {
	try {
		return new URL(url).host;
	} catch {
		return undefined;
	}
}

function captureOf(clients: ClientStatus[]): CaptureMode | undefined {
	if (clients.length === 0) {
		return undefined;
	}
	const first = clients[0].bridge;
	return clients.every(client => client.bridge === first)
		? first
			? "direct"
			: "spy"
		: undefined;
}

function Sections({
	connection,
	section,
	setSection,
}: {
	connection: InspectConnection;
	section: Section;
	setSection: (section: Section) => void;
}) {
	const t = useMessages();
	const ignoredEvents = useIgnoredEventsSettings();
	const replay = useRequestReplay(setSection);

	// Sections stay mounted (display-none) so in-progress state survives.
	return (
		<div className="flex min-h-0 flex-1 flex-col sm:flex-row">
			<Rail
				section={section}
				sections={["timeline", "execute", "clients"]}
				onSelect={setSection}
			/>
			<div
				className={`flex min-h-0 min-w-0 flex-1 flex-col ${section === "timeline" ? "" : "hidden"}`}
			>
				<Timeline
					onEdit={replay.edit}
					events={connection.events}
					clients={connection.clients}
					emptyStateHint={
						<>
							{t.waitingHint} <strong>{t.connect}</strong> {t.networkHint}
						</>
					}
					ignoredEvents={{
						settings: ignoredEvents.settings,
						onChange: ignoredEvents.save,
						suggestions: IGNORE_SUGGESTIONS,
					}}
				/>
			</div>
			<div
				className={`flex min-h-0 min-w-0 flex-1 flex-col ${section === "execute" ? "" : "hidden"}`}
			>
				<Execute
					ref={replay.editor}
					clients={connection.clients}
					events={connection.events}
					execute={connection.execute}
					suggestedEvents={SUGGESTED_EVENTS}
					paramsStub={name => stubs[name]}
					emptyState={
						<p className="rounded-lg border border-neutral-200 bg-white p-4 text-xs leading-relaxed text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
							{t.executeEmpty}
						</p>
					}
				/>
			</div>
			<div
				className={`flex min-h-0 min-w-0 flex-1 flex-col ${section === "clients" ? "" : "hidden"}`}
			>
				<Clients
					active={section === "clients"}
					clients={connection.clients}
					emptyState={
						<p className="rounded-lg border border-neutral-200 bg-white p-4 text-xs leading-relaxed text-neutral-500 dark:border-neutral-800 dark:bg-neutral-900">
							{t.clientsEmpty}
						</p>
					}
					bridgeWarning={t.noBridge}
					onDeleteClient={clientId => {
						void connection.deleteClients([clientId]).catch(() => {});
					}}
					renderClientActions={clientId =>
						connection.clients.some(
							client => client.clientId === clientId && client.canRevokeAccess,
						) ? (
							<div className="px-3 py-2">
								<Button
									variant="outline"
									size="sm"
									onClick={() => connection.revokeClient(clientId)}
								>
									{t.revoke}
								</Button>
							</div>
						) : null
					}
				/>
			</div>
		</div>
	);
}
