import { ModalPageSurface, useNavigator, usePanelParams } from "@vkma.dev/router/preset";
import { CellButton, Group, ModalPageHeader, PanelHeaderClose, SimpleCell } from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { personOf } from "../../data";
import { INITIAL_LISTS } from "../../data";
import { useAppState } from "../../store";
import { InitialsAvatar } from "../../ui";
import { listPanel } from "./lists.panel";

export default function MembersModal(): ReactElement | null {
	const navigator = useNavigator();
	const { id } = usePanelParams(listPanel);
	const list = useAppState().lists.find(candidate => candidate.id === id);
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
					Участники списка
				</ModalPageHeader>
			}
		>
			<Group separator="hide">
				{list.memberIds.map(personId => {
					const person = personOf(personId);
					return (
						<SimpleCell
							key={personId}
							before={<InitialsAvatar name={person.name} size={40} />}
							subtitle={personId === list.ownerId ? "Владелец" : "Участник"}
						>
							{person.name}
						</SimpleCell>
					);
				})}
			</Group>
			<Group separator="hide">
				<CellButton
					onClick={() =>
						void navigator.showModal(listPanel.modals["members.invite"], {
							params: { id },
						})
					}
				>
					Пригласить друзей
				</CellButton>
				{INITIAL_LISTS.some(candidate => candidate.id === id) && (
					<CellButton
						onClick={() =>
							void navigator.showModal(listPanel.modals["members.share"], {
								params: { id },
								props: {
									note: "По ссылке откроется исходный список без ваших правок.",
								},
							})
						}
					>
						Поделиться демо-списком
					</CellButton>
				)}
			</Group>
		</ModalPageSurface>
	);
}
