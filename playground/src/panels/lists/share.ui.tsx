import {
	ModalCardSurface,
	useModalProps,
	useNavigator,
	usePanelParams,
} from "@vkma.dev/router/preset";
import { Box, Button, ButtonGroup, Text } from "@vkontakte/vkui";
import { useState, type ReactElement } from "react";
import { shareList } from "../../bridge-actions";
import { useAppState } from "../../store";
import { listPanel } from "./lists.panel";

export default function ShareListCard(): ReactElement | null {
	const { id } = usePanelParams(listPanel);
	const { note } = useModalProps(listPanel.modals["members.share"]) ?? {};
	const navigator = useNavigator();
	const [sending, setSending] = useState(false);
	const list = useAppState().lists.find(candidate => candidate.id === id);
	if (list === undefined) {
		return null;
	}

	const share = async (): Promise<void> => {
		setSending(true);
		const shared = await shareList(id);
		setSending(false);
		if (shared) {
			navigator.hideModal();
		}
	};

	return (
		<ModalCardSurface
			title="Поделиться списком"
			description={note ?? "Изменения хранятся на вашем устройстве и не попадут в ссылку."}
			actions={
				<ButtonGroup stretched gap="s">
					<Button size="l" stretched loading={sending} onClick={() => void share()}>
						Выбрать получателя
					</Button>
					<Button
						size="l"
						mode="secondary"
						stretched
						disabled={sending}
						onClick={() => navigator.hideModal()}
					>
						Отмена
					</Button>
				</ButtonGroup>
			}
		>
			<Box padding="m" style={{ textAlign: "center" }}>
				<Text weight="2">{list.title}</Text>
			</Box>
		</ModalCardSurface>
	);
}
