import { useRouter } from "@tanstack/react-router";
import {
	createVkLink,
	useNavigator,
	usePanelParams,
	usePanelSearch,
} from "@vkma.dev/router/preset";
import { Icon20WriteOutline } from "@vkontakte/icons";
import {
	Box,
	Button,
	Checkbox,
	Group,
	PanelHeader,
	PanelHeaderBack,
	Placeholder,
	SimpleCell,
	Tabs,
	TabsItem,
	Text,
	Title,
} from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { showNotice, updateTask, useAppState } from "../../store";
import { listPanel, taskPanel, type TaskFilter } from "./lists.panel";

const TaskLink = createVkLink(SimpleCell);
const filters: Array<{ value: TaskFilter; label: string }> = [
	{ value: "all", label: "Все" },
	{ value: "active", label: "В работе" },
	{ value: "done", label: "Готово" },
];

export default function ListPanel(): ReactElement | null {
	const router = useRouter();
	const navigator = useNavigator();
	const { id } = usePanelParams(listPanel);
	const filter = usePanelSearch(listPanel)?.tasks ?? "all";
	const { lists } = useAppState();
	const list = lists.find(candidate => candidate.id === id);
	if (list === undefined) {
		return null;
	}

	const done = list.tasks.filter(task => task.done).length;
	const visible = list.tasks.filter(
		task => filter === "all" || task.done === (filter === "done"),
	);
	const goBack = (): void => {
		if (router.history.canGoBack()) {
			navigator.back();
		} else {
			void navigator.replace({ to: "/" });
		}
	};

	return (
		<>
			<PanelHeader delimiter="none" before={<PanelHeaderBack onClick={goBack} />}>
				Список дел
			</PanelHeader>
			<Group separator="hide" className="lists-surface">
				<Box className="lists-intro">
					<div>
						<Title level="1" Component="h1">
							{list.title}
						</Title>
						{list.description && (
							<Text className="lists-intro__description">{list.description}</Text>
						)}
					</div>
					<Button
						size="l"
						onClick={() =>
							void navigator.showModal(listPanel.modals.add, { params: { id } })
						}
					>
						Добавить дело
					</Button>
				</Box>
				<Tabs mode="accent" className="lists-filters">
					{filters.map(({ value, label }) => (
						<TabsItem
							key={value}
							id={`task-filter-${value}`}
							aria-controls="task-results"
							selected={filter === value}
							onClick={() =>
								void navigator.replace(
									listPanel,
									{ id },
									{
										search: { tasks: value === "all" ? undefined : value },
									},
								)
							}
						>
							{label}
						</TabsItem>
					))}
				</Tabs>
				<Text className="lists-summary">
					Готово {done} из {list.tasks.length}
				</Text>
				<div id="task-results" role="tabpanel" aria-labelledby={`task-filter-${filter}`}>
					{visible.map(task => (
						<div className="task-row" key={task.id}>
							<Checkbox
								checked={task.done}
								aria-label={task.title}
								onChange={event => {
									const done = event.target.checked;
									if (
										filter !== "all" &&
										document.activeElement === event.target
									) {
										document.getElementById(`task-filter-${filter}`)?.focus();
									}
									updateTask(id, task.id, { done });
									if (filter !== "all") {
										showNotice(
											done
												? "Дело отмечено выполненным"
												: "Дело снова в работе",
										);
									}
								}}
							/>
							<TaskLink
								page={taskPanel}
								params={{ id, taskId: task.id }}
								aria-label={`Редактировать: ${task.title}`}
								after={<Icon20WriteOutline className="list-chevron" />}
								multiline
							>
								<span className={task.done ? "task-row__completed" : undefined}>
									{task.title}
								</span>
							</TaskLink>
						</div>
					))}
					{visible.length === 0 && (
						<Placeholder
							title={
								list.tasks.length === 0
									? "Добавьте первое дело"
									: "В этой вкладке пока пусто"
							}
						/>
					)}
				</div>
				<Box className="list-actions">
					<Button
						mode="secondary"
						size="l"
						onClick={() =>
							void navigator.showModal(listPanel.modals.members, { params: { id } })
						}
					>
						Участники и ссылка
					</Button>
					<Button
						mode="tertiary"
						size="l"
						onClick={() =>
							void navigator.showModal(listPanel.modals.edit, { params: { id } })
						}
					>
						Изменить список
					</Button>
				</Box>
			</Group>
		</>
	);
}
