import { defineGlobalModal, ModalPageSurface, useNavigator } from "@vkma.dev/router/preset";
import { ModalPageHeader, PanelHeaderClose } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { addList } from "../../store";
import { ItemForm } from "./item-form";
import { listPanel } from "./lists.panel";

function CreateListModal(): ReactElement {
	const navigator = useNavigator();
	return (
		<ModalPageSurface
			hideCloseButton
			header={
				<ModalPageHeader
					before={<PanelHeaderClose onClick={() => navigator.hideModal()} />}
				>
					Новый список
				</ModalPageHeader>
			}
		>
			<ItemForm
				detailsLabel="Описание"
				placeholder="Например, покупки на выходные"
				submitLabel="Создать список"
				onSave={(title, description) => {
					const list = addList({ title, description });
					void navigator.replace(listPanel, { id: list.id });
				}}
			/>
		</ModalPageSurface>
	);
}

export const createListModal = defineGlobalModal("create", { component: CreateListModal });
