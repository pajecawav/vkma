import {
	createVkLink,
	Modals,
	NotFound,
	Popouts,
	useActiveStory,
	useInflate,
	VkView,
	type AppHandle,
} from "@vkma.dev/router/preset";
import { storyKeyOf } from "@vkma.dev/router/vkui";
import {
	Icon28ListCheckOutline,
	Icon28MailOutline,
	Icon28UserCircleOutline,
} from "@vkontakte/icons";
import {
	Cell,
	Epic,
	Group,
	Panel,
	PanelHeader,
	PanelHeaderContent,
	Snackbar,
	SplitCol,
	SplitLayout,
	Tabbar,
	TabbarItem,
	useAdaptivityConditionalRender,
} from "@vkontakte/vkui";
import type { ComponentType } from "react";
import { DebugOverlay } from "./debug";
import { invitationsPanel } from "./panels/invitations/invitations.panel";
import { listsPanel } from "./panels/lists/lists.panel";
import { profilePanel } from "./panels/profile/profile.panel";
import { dismissNotice, useAppState } from "./store";

const CellLink = createVkLink(Cell);
const TabbarItemLink = createVkLink(TabbarItem);

interface TabConfig {
	id: string;
	label: string;
	// the typed hub handles: all tab roots are param-less, so the links
	// demand no params; a bare `PanelPage` default would demand them
	page: typeof listsPanel | typeof invitationsPanel | typeof profilePanel;
	Icon: ComponentType;
}

const TABS: TabConfig[] = [
	{ id: "lists", label: "Списки", page: listsPanel, Icon: Icon28ListCheckOutline },
	{
		id: "invitations",
		label: "Приглашения",
		page: invitationsPanel,
		Icon: Icon28MailOutline,
	},
	{ id: "profile", label: "Профиль", page: profilePanel, Icon: Icon28UserCircleOutline },
];

export function AppShell({ app }: { app: AppHandle }) {
	useInflate(app);
	const activeStory = useActiveStory(app);
	const { viewWidth } = useAdaptivityConditionalRender();
	const { notice } = useAppState();

	if (activeStory === null) {
		return (
			<>
				<NotFound />
				<DebugOverlay />
			</>
		);
	}

	return (
		<>
			<SplitLayout header={<PanelHeader delimiter="none" />} center>
				{viewWidth.tabletPlus && (
					<SplitCol
						className={viewWidth.tabletPlus.className}
						width="248px"
						maxWidth="248px"
						fixed
					>
						<Panel>
							<PanelHeader delimiter="none">
								<PanelHeaderContent subtitle="VKMA Playground">
									Списки
								</PanelHeaderContent>
							</PanelHeader>
							<Group separator="hide">
								{TABS.map(({ id, label, page, Icon }) => (
									<CellLink
										key={id}
										before={<Icon />}
										activated={activeStory === id}
										page={page}
										replace
									>
										{label}
									</CellLink>
								))}
							</Group>
						</Panel>
					</SplitCol>
				)}
				<SplitCol maxWidth="760px" stretchedOnMobile autoSpaced>
					<Epic
						activeStory={activeStory}
						tabbar={
							viewWidth.tabletMinus && (
								<Tabbar
									className={`${viewWidth.tabletMinus.className ?? ""} playground-tabbar`}
								>
									{TABS.map(({ id, label, page, Icon }) => (
										<TabbarItemLink
											key={id}
											label={label}
											selected={activeStory === id}
											className="playground-tabbar__link"
											page={page}
											replace
										>
											<Icon />
										</TabbarItemLink>
									))}
								</Tabbar>
							)
						}
					>
						{Object.values(app.views).map(view => (
							<VkView key={view.id} view={view} nav={storyKeyOf(view.id)} />
						))}
					</Epic>
				</SplitCol>
			</SplitLayout>
			<Modals entries={app.modals} />
			<Popouts entries={app.popouts} />
			{notice !== null && (
				<Snackbar key={notice.id} onClose={dismissNotice} onClosed={dismissNotice}>
					{notice.text}
				</Snackbar>
			)}
			<DebugOverlay />
		</>
	);
}
