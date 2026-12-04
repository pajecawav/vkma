import { createVkLink, useNavigator, usePanelSearch } from "@vkma.dev/router/preset";
import { Icon16Users2Outline, Icon20ChevronRight } from "@vkontakte/icons";
import {
	Box,
	Button,
	Group,
	PanelHeader,
	Placeholder,
	RichCell,
	Tabs,
	TabsItem,
	Text,
	Title,
} from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { useAppState, type ListFilter } from "../../store";
import { createListModal } from "./create.ui";
import { listPanel, listsPanel } from "./lists.panel";

const ListLink = createVkLink(RichCell);
const filters: Array<{ value: ListFilter; label: string }> = [
	{ value: "all", label: "Все" },
	{ value: "mine", label: "Личные" },
	{ value: "shared", label: "Общие" },
];

export default function ListsPanel(): ReactElement {
	const navigator = useNavigator();
	const { lists, settings } = useAppState();
	const filter = usePanelSearch(listsPanel)?.filter ?? settings.defaultFilter;
	const visible = lists.filter(list => {
		const shared = list.memberIds.length > 1;
		return filter === "all" || (filter === "shared" ? shared : !shared);
	});

	return (
		<>
			<PanelHeader delimiter="none">Списки</PanelHeader>
			<Group separator="hide" className="lists-surface">
				<Box className="lists-intro">
					<div>
						<Title level="1" Component="h1">
							Мои списки
						</Title>
						<Text className="lists-intro__description">
							Дела, покупки и планы с друзьями
						</Text>
					</div>
					<Button
						size="l"
						onClick={() => void navigator.showGlobalModal(createListModal)}
					>
						Новый список
					</Button>
				</Box>
				<Tabs mode="accent" className="lists-filters">
					{filters.map(({ value, label }) => (
						<TabsItem
							key={value}
							id={`lists-filter-${value}`}
							aria-controls="lists-results"
							selected={filter === value}
							onClick={() =>
								void navigator.replace({ to: "/", search: { filter: value } })
							}
						>
							{label}
						</TabsItem>
					))}
				</Tabs>
				<div id="lists-results" role="tabpanel" aria-labelledby={`lists-filter-${filter}`}>
					{visible.map(list => {
						const done = list.tasks.filter(task => task.done).length;
						const kind = list.memberIds.length > 1 ? "Общий список" : "Личный список";
						return (
							<ListLink
								key={list.id}
								page={listPanel}
								params={{ id: list.id }}
								multiline={!settings.compactList}
								className="list-item"
								after={<Icon20ChevronRight className="list-chevron" />}
								aria-label={`${list.title}. ${kind}. Готово ${done} из ${list.tasks.length}`}
								before={
									<span className="list-progress" aria-hidden="true">
										{done}/{list.tasks.length}
									</span>
								}
								subtitle={
									<span className="list-item__description">
										{!settings.compactList && list.description
											? list.description
											: kind}
									</span>
								}
							>
								<span className="list-item__title">{list.title}</span>
								{list.memberIds.length > 1 && (
									<span className="list-item__shared" aria-hidden="true">
										<Icon16Users2Outline />
									</span>
								)}
							</ListLink>
						);
					})}
					{visible.length === 0 && (
						<Placeholder title="Здесь пока нет списков">
							Выберите другой фильтр или создайте список.
						</Placeholder>
					)}
				</div>
			</Group>
		</>
	);
}
