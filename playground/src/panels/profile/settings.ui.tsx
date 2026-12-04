import { useNavigator, usePanelSearch } from "@vkma.dev/router/preset";
import { Icon28DeleteOutline, Icon28SlidersOutline } from "@vkontakte/icons";
import {
	CellButton,
	Footer,
	Group,
	Header,
	PanelHeader,
	PanelHeaderBack,
	SimpleCell,
} from "@vkontakte/vkui";
import { useEffect, type ReactElement } from "react";
import { resetPopout, settingsModal } from "../../overlays";
import { profileSettingsPanel } from "./profile.panel";
import { SettingsControls } from "./settings-controls";

export default function ProfileSettingsPanel(): ReactElement {
	const navigator = useNavigator();
	const section = usePanelSearch(profileSettingsPanel)?.section;

	useEffect(() => {
		if (section === "privacy") {
			document.getElementById("lists-privacy")?.scrollIntoView({ block: "start" });
		}
	}, [section]);

	return (
		<>
			<PanelHeader
				delimiter="none"
				before={<PanelHeaderBack onClick={() => navigator.back()} />}
			>
				Настройки
			</PanelHeader>
			<SettingsControls />
			<Group separator="hide" header={<Header size="s">Дополнительно</Header>}>
				<CellButton
					before={<Icon28SlidersOutline />}
					subtitle="Быстрое окно настроек поверх текущего экрана"
					onClick={() => void navigator.showGlobalModal(settingsModal)}
				>
					Открыть быстрые настройки
				</CellButton>
				{section !== "privacy" && (
					<CellButton
						subtitle="Быстрый переход к privacy-разделу"
						onClick={() =>
							void navigator.push({
								to: "/settings",
								search: { section: "privacy" },
							})
						}
					>
						Перейти к данным и приватности
					</CellButton>
				)}
			</Group>
			<Group
				separator="hide"
				id="lists-privacy"
				header={
					<Header
						size="s"
						subtitle={
							section === "privacy" ? "Раздел открыт по прямой ссылке" : undefined
						}
					>
						Данные и приватность
					</Header>
				}
			>
				<SimpleCell
					multiline
					subtitle="Списки, дела и приглашения хранятся на этом устройстве. Настройки вида сохраняются отдельно через VK Storage."
				>
					Как хранятся данные
				</SimpleCell>
				<CellButton
					before={<Icon28DeleteOutline />}
					appearance="negative"
					onClick={() => navigator.showPopout(resetPopout)}
				>
					Восстановить демо-данные
				</CellButton>
			</Group>
			<Group separator="hide" style={{ paddingBottom: 72 }}>
				<Footer>Сброс не меняет настройки вида и профиль VK.</Footer>
			</Group>
		</>
	);
}
