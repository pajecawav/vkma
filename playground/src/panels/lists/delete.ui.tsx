import { useNavigator } from "@vkma.dev/router/preset";
import { Alert } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { removeList, showNotice } from "../../store";

export function DeleteListPopout({
	id,
	onClose,
}: {
	id: string;
	onClose: () => void;
}): ReactElement {
	const navigator = useNavigator();
	return (
		<Alert
			title="Удалить список?"
			description="Все дела из этого списка тоже удалятся."
			onClosed={onClose}
			onClose={onClose}
			actions={[
				{ title: "Отмена", mode: "cancel" },
				{
					title: "Удалить",
					mode: "destructive",
					autoCloseDisabled: true,
					action: () => {
						removeList(id);
						showNotice("Список удалён");
						void navigator.replace({ to: "/" });
					},
				},
			]}
		/>
	);
}
