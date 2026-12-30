/**
 * @vkma.dev/ui, the design system of the vkma.dev surfaces: design
 * tokens (Tailwind v4 CSS-first, see `styles.css`), the icon set and the
 * presentational devtools panel components. Everything here renders data
 * handed in via props. Data sources (devframe RPC, extension messaging)
 * live with the consumers.
 */
export { EventRow, RequestGroup } from "./components/EventRow.tsx";
export { ParamsEditor } from "./components/ParamsEditor.tsx";
export { ParamsPreview, useParamsPreview } from "./components/ParamsPreview.tsx";
export { TokenInfo, TokenMenu, useTokenExpired } from "./components/TokenInfo.tsx";
export { requestCode } from "./lib/format.ts";
export { useCallPaste } from "./lib/use-call-paste.ts";
export type { RequestGroupProps } from "./components/EventRow.tsx";
export { CopyInput } from "./components/CopyInput.tsx";
export { Button } from "./components/Button.tsx";
export { IconButton } from "./components/IconButton.tsx";
export { Modal } from "./components/Modal.tsx";
export type { ModalProps } from "./components/Modal.tsx";
export { Switch } from "./components/Switch.tsx";
export type { SwitchProps } from "./components/Switch.tsx";
export { Tooltip } from "./components/Tooltip.tsx";
export type { TooltipProps, TooltipPlacement } from "./components/Tooltip.tsx";
export { ClientDot } from "./components/ClientDot.tsx";
export { StatusLine, STATUS_META } from "./components/StatusLine.tsx";
export { Timeline } from "./components/Timeline.tsx";
export { apiSummary, timelineSearch } from "./lib/timeline-search.ts";
export { diffResponses } from "./lib/response-diff.ts";
export type { IgnoredEventsControl } from "./components/Timeline.tsx";
export { IgnoredEventsEditor } from "./components/IgnoredEventsEditor.tsx";
export type { IgnoredEventsEditorProps } from "./components/IgnoredEventsEditor.tsx";
export { ClientSelect } from "./components/ClientSelect.tsx";
export type { ClientSelectProps } from "./components/ClientSelect.tsx";
export { EventNameField } from "./components/EventNameField.tsx";
export type { EventNameFieldProps } from "./components/EventNameField.tsx";
export { Execute, useRequestReplay } from "./components/Execute.tsx";
export {
	EMPTY_EXECUTE_DRAFT,
	EXECUTE_DRAFT_STORAGE_KEY,
	executeDraftKey,
	parseExecuteDraft,
	resolveExecuteTarget,
	settleOwnWrite,
	sameExecuteDraft,
} from "./lib/execute-draft.ts";
export type { ExecuteDraft } from "./lib/execute-draft.ts";
export { Clients } from "./components/Clients.tsx";
export { LaunchParams } from "./components/LaunchParams.tsx";
export { Rail } from "./components/Rail.tsx";
export type { Section } from "./components/Rail.tsx";
export { TopBar } from "./components/TopBar.tsx";
export type { TopBarOverflow } from "./components/TopBar.tsx";
export { JsonTree } from "./components/JsonTree.tsx";
export { UiProvider } from "./provider.tsx";
export { useI18n, LOCALE_KEY, type Locale, type LocaleStorage } from "./i18n.tsx";
export { LanguageSwitch } from "./components/LanguageSwitch.tsx";
export { FabPositionControl } from "./components/FabPositionControl.tsx";
export {
	ArrowInIcon,
	ArrowOutIcon,
	CheckIcon,
	ChevronIcon,
	ClientsIcon,
	CrossIcon,
	DiamondIcon,
	ExecuteIcon,
	FrameIcon,
	GlobeIcon,
	LocateIcon,
	MonitorIcon,
	MoonIcon,
	MoreIcon,
	PhoneIcon,
	PlayIcon,
	PauseIcon,
	RefreshIcon,
	SunIcon,
	TimelineIcon,
	TrashIcon,
	WarningIcon,
	VkmaLogoIcon,
	PlatformIcon,
	PanelRightIcon,
} from "./components/icons.tsx";
export { clientColor } from "./lib/colors.ts";
export {
	DEFAULT_IGNORED_EVENTS,
	DEFAULT_IGNORED_SETTINGS,
	ignoreName,
	parseIgnoredSettings,
	resolveIgnoredNames,
} from "./lib/ignored-events.ts";
export type { IgnoredEventsSettings } from "./lib/ignored-events.ts";
export {
	formatDuration,
	formatJson,
	formatPayloadPreview,
	formatTime,
	platformLabel,
	relativeTime,
	shortId,
} from "./lib/format.ts";
