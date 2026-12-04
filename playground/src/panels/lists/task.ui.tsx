import { useRouter } from "@tanstack/react-router";
import { useNavigator, usePanelParams, useEnableSwipeBack } from "@vkma.dev/router/preset";
import { Group, PanelHeader, PanelHeaderBack } from "@vkontakte/vkui";
import { useState, type ReactElement } from "react";
import type { Task } from "../../data";
import { updateTask, useAppState } from "../../store";
import { ItemForm } from "./item-form";
import { listPanel, taskPanel } from "./lists.panel";

function TaskEditor({
	listId,
	task,
	onBack,
}: {
	listId: string;
	task: Task;
	onBack: () => void;
}): ReactElement {
	const [dirty, setDirty] = useState(false);
	useEnableSwipeBack(!dirty, taskPanel);

	return (
		<ItemForm
			title={task.title}
			details={task.note}
			detailsLabel="Заметка"
			placeholder="Название дела"
			submitLabel="Сохранить"
			onDirtyChange={setDirty}
			onSave={(title, note) => {
				updateTask(listId, task.id, { title, note });
				onBack();
			}}
		/>
	);
}

export default function TaskPanel(): ReactElement | null {
	const router = useRouter();
	const navigator = useNavigator();
	const { id, taskId } = usePanelParams(taskPanel);
	const list = useAppState().lists.find(candidate => candidate.id === id);
	const task = list?.tasks.find(candidate => candidate.id === taskId);
	if (task === undefined) {
		return null;
	}
	const goBack = (): void => {
		if (router.history.canGoBack()) {
			navigator.back();
		} else {
			void navigator.replace(listPanel, { id });
		}
	};

	return (
		<>
			<PanelHeader delimiter="none" before={<PanelHeaderBack onClick={goBack} />}>
				Дело
			</PanelHeader>
			<Group separator="hide">
				<TaskEditor key={`${id}/${taskId}`} listId={id} task={task} onBack={goBack} />
			</Group>
		</>
	);
}
