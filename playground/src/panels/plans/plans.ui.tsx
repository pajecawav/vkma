import { createVkLink, useNavigator, usePanelSearch } from "@vkma.dev/router/preset";
import {
	Button,
	CellButton,
	Footer,
	Group,
	Header,
	HorizontalScroll,
	PanelHeader,
	Placeholder,
	RichCell,
	Tabs,
	TabsItem,
} from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { personOf } from "../../data";
import { RouteReadout } from "../../route-readout";
import { usePlannerState, type MeetingFilter } from "../../store";
import { InitialsAvatar } from "../../ui";
import { aboutPanel } from "../profile/profile.panel";
import { createMeetingModal } from "./create.ui";
import { meetingPanel, plansPanel, type MeetingSearch } from "./plans.panel";

const RichCellLink = createVkLink(RichCell);
const ButtonLink = createVkLink(Button);

const FILTERS: Array<{ id: MeetingFilter; label: string }> = [
	{ id: "all", label: "Все" },
	{ id: "mine", label: "Мои" },
	{ id: "weekend", label: "Выходные" },
];

export default function PlansPanel(): ReactElement {
	const navigator = useNavigator();
	const search = usePanelSearch(plansPanel);
	const { meetings, settings } = usePlannerState();
	const filter = search?.filter ?? settings.defaultFilter;
	const demoMeeting = meetings.find(meeting => meeting.id === "navigation") ?? meetings[0];
	const visible = meetings.filter(meeting => {
		if (filter === "mine") {
			return meeting.organizerId === "me";
		}
		if (filter === "weekend") {
			return meeting.day === "Суббота";
		}
		return true;
	});

	return (
		<>
			<PanelHeader>Расписание</PanelHeader>
			<Group>
				<section className="router-tour" aria-labelledby="router-tour-title">
					<h1 id="router-tour-title">Маршрут по встрече</h1>
					<p>
						{demoMeeting === undefined
							? "Добавьте встречу в расписание, чтобы пройти маршрут."
							: "Откройте встречу на вкладке участников, затем нажмите «Участники и приглашения» и «Поделиться списком». Кнопка браузера «Назад» вернёт к участникам."}
					</p>
					<ol className="router-tour__stops">
						<li>Планы</li>
						<li>Встреча</li>
						<li>Участники</li>
						<li>Ссылка</li>
					</ol>
					<div className="router-tour__actions">
						{demoMeeting !== undefined && (
							<Button
								size="m"
								onClick={() =>
									void navigator.push(
										meetingPanel,
										{ id: demoMeeting.id },
										{ search: { tab: "people" } satisfies MeetingSearch },
									)
								}
							>
								Начать со встречи
							</Button>
						)}
						<ButtonLink page={aboutPanel} size="m" mode="tertiary">
							Все сценарии
						</ButtonLink>
					</div>
				</section>
				<RouteReadout />
			</Group>
			<Group>
				<HorizontalScroll>
					<Tabs withScrollToSelectedTab>
						{FILTERS.map(item => (
							<TabsItem
								key={item.id}
								id={`plans-tab-${item.id}`}
								selected={filter === item.id}
								aria-controls="plans-list"
								onClick={() =>
									void navigator.replace({
										to: "/",
										search: { filter: item.id },
									})
								}
							>
								{item.label}
							</TabsItem>
						))}
					</Tabs>
				</HorizontalScroll>
			</Group>
			<Group
				id="plans-list"
				header={
					<Header size="s" subtitle={`${visible.length} в расписании`}>
						Ближайшие встречи
					</Header>
				}
			>
				{visible.map(meeting => {
					const organizer = personOf(meeting.organizerId);
					return (
						<RichCellLink
							key={meeting.id}
							page={meetingPanel}
							params={{ id: meeting.id }}
							preload="intent"
							multiline={!settings.compactList}
							before={<InitialsAvatar name={organizer.name} size={44} />}
							subtitle={`${meeting.day} · ${meeting.time}`}
							extraSubtitle={meeting.place}
						>
							{meeting.title}
						</RichCellLink>
					);
				})}
				{visible.length === 0 && (
					<Placeholder title="Здесь пока свободно">
						Создайте встречу или смените фильтр расписания.
					</Placeholder>
				)}
				<CellButton
					onClick={() => void navigator.showGlobalModal(createMeetingModal)}
					subtitle="Добавьте время, место и описание"
				>
					Новая встреча
				</CellButton>
			</Group>
			<Footer>
				Расписание хранится внутри приложения, пока оно открыто. Фильтр по умолчанию
				сохраняется на следующий запуск.
			</Footer>
		</>
	);
}
