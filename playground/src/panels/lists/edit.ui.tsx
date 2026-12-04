import {
	ModalPageSurface,
	useEnableSwipeBack,
	useNavigator,
	usePanelParams,
} from "@vkma.dev/router/preset";
import { Box, Button, ModalPageHeader, PanelHeaderClose } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { updateList, useAppState } from "../../store";
import { ItemForm } from "./item-form";
import { listPanel } from "./lists.panel";

export default function EditListModal(): ReactElement | null {
	const navigator = useNavigator();
	const { id } = usePanelParams(listPanel);
	const list = useAppState().lists.find(candidate => candidate.id === id);
	useEnableSwipeBack(false, listPanel);
	if (list === undefined) {
		return null;
	}

	return (
		<ModalPageSurface
			hideCloseButton
			header={
				<ModalPageHeader
					before={<PanelHeaderClose onClick={() => navigator.hideModal()} />}
				>
					Изменить список
				</ModalPageHeader>
			}
		>
			<ItemForm
				title={list.title}
				details={list.description}
				detailsLabel="Описание"
				placeholder="Название списка"
				submitLabel="Сохранить"
				onSave={(title, description) => {
					updateList(id, { title, description });
					navigator.hideModal();
				}}
			/>
			<Box padding="system">
				<Button
					mode="tertiary"
					appearance="negative"
					size="l"
					onClick={() => navigator.showPopout(listPanel.popouts.delete, { id })}
				>
					Удалить список
				</Button>
			</Box>
		</ModalPageSurface>
	);
}
