import {
	ModalPageSurface,
	useEnableSwipeBack,
	useNavigator,
	usePanelParams,
	usePanelSearch,
} from "@vkma.dev/router/preset";
import { ModalPageHeader, PanelHeaderClose } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { addTask, showNotice } from "../../store";
import { ItemForm } from "./item-form";
import { listPanel } from "./lists.panel";

export default function AddTaskModal(): ReactElement {
	const navigator = useNavigator();
	const { id } = usePanelParams(listPanel);
	const doneOnly = usePanelSearch(listPanel)?.tasks === "done";
	useEnableSwipeBack(false, listPanel);

	return (
		<ModalPageSurface
			hideCloseButton
			header={
				<ModalPageHeader
					before={<PanelHeaderClose onClick={() => navigator.hideModal()} />}
				>
					Новое дело
				</ModalPageHeader>
			}
		>
			<ItemForm
				detailsLabel="Заметка"
				placeholder="Например, купить билеты"
				submitLabel="Добавить"
				onSave={(title, note) => {
					addTask(id, { title, note });
					navigator.hideModal();
					showNotice(
						doneOnly ? "Дело добавлено во вкладку «В работе»" : "Дело добавлено",
					);
				}}
			/>
		</ModalPageSurface>
	);
}
