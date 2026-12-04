import { createVkLink, useNavigator, usePanelParams } from "@vkma.dev/router/preset";
import { Icon28CancelOutline, Icon28CheckCircleOutline } from "@vkontakte/icons";
import {
	Box,
	Button,
	ButtonGroup,
	CellButton,
	Group,
	Header,
	PanelHeader,
	PanelHeaderBack,
	SimpleCell,
	Text,
	Title,
} from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { personOf, type InvitationStatus } from "../../data";
import { answerInvitation, showNotice, useAppState } from "../../store";
import { InitialsAvatar } from "../../ui";
import { listPanel } from "../lists/lists.panel";
import { invitationPanel, invitationsPanel } from "./invitations.panel";

const CellButtonLink = createVkLink(CellButton);

function answerNotice(status: Exclude<InvitationStatus, "pending">): string {
	return status === "accepted"
		? "Приглашение принято. Список появился во вкладке «Общие»."
		: "Приглашение отклонено.";
}

export default function InvitationPanel(): ReactElement | null {
	const navigator = useNavigator();
	const { id } = usePanelParams(invitationPanel);
	const { invitations, lists } = useAppState();
	const invitation = invitations.find(candidate => candidate.id === id);
	if (invitation === undefined) {
		return null;
	}
	const sender = personOf(invitation.fromId);
	const list = lists.find(candidate => candidate.id === `invitation-${id}`);

	const answer = (status: Exclude<InvitationStatus, "pending">): void => {
		if (invitation.status !== "pending") {
			return;
		}
		answerInvitation(invitation.id, status);
		showNotice(answerNotice(status));
	};

	return (
		<>
			<PanelHeader
				delimiter="none"
				before={<PanelHeaderBack onClick={() => navigator.back()} />}
			>
				Приглашение
			</PanelHeader>
			<Group separator="hide">
				<Box
					style={{
						display: "flex",
						alignItems: "center",
						gap: 16,
						padding: 20,
					}}
				>
					<InitialsAvatar name={sender.name} size={72} />
					<Box style={{ minWidth: 0 }}>
						<Title level="2">{invitation.title}</Title>
						<Text style={{ color: "var(--vkui--color_text_secondary)" }}>
							Приглашает {sender.name}
						</Text>
					</Box>
				</Box>
			</Group>
			<Group separator="hide" header={<Header size="s">Сообщение</Header>}>
				<Box style={{ padding: "0 16px 16px" }}>
					<Text>{invitation.note}</Text>
				</Box>
			</Group>
			{invitation.status === "pending" ? (
				<Group separator="hide">
					<Box style={{ padding: 16 }}>
						<ButtonGroup mode="horizontal" gap="m" stretched>
							<Button size="l" stretched onClick={() => answer("accepted")}>
								Принять
							</Button>
							<Button
								size="l"
								stretched
								mode="secondary"
								onClick={() => answer("declined")}
							>
								Отклонить
							</Button>
						</ButtonGroup>
					</Box>
				</Group>
			) : (
				<Group separator="hide" header={<Header size="s">Ваш ответ</Header>}>
					<SimpleCell
						before={
							invitation.status === "accepted" ? (
								<Icon28CheckCircleOutline
									style={{ color: "var(--vkui--color_icon_positive)" }}
								/>
							) : (
								<Icon28CancelOutline />
							)
						}
						subtitle={
							invitation.status === "accepted"
								? "Вы приняли приглашение в общий список"
								: "Ответ уже отправлен, изменить его нельзя"
						}
						multiline
					>
						{invitation.status === "accepted"
							? "Приглашение принято"
							: "Приглашение отклонено"}
					</SimpleCell>
					{list === undefined ? (
						<CellButtonLink page={invitationsPanel}>К приглашениям</CellButtonLink>
					) : (
						<CellButtonLink page={listPanel} params={{ id: list.id }}>
							Открыть список
						</CellButtonLink>
					)}
				</Group>
			)}
		</>
	);
}
