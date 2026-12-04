import { Footer, FormItem, Group, Header, Select, SimpleCell, Switch } from "@vkontakte/vkui";
import { useId, type ReactElement } from "react";
import { saveSettings, useAppState, type ListSettings } from "../../store";

/** Controlled settings shared by the full panel and the global route modal. */
export function SettingsControls(): ReactElement {
	const filterId = useId();
	const { settings, settingsStatus } = useAppState();
	const disabled = settingsStatus === "loading";

	const update = (patch: Partial<ListSettings>): void => {
		void saveSettings({ ...settings, ...patch });
	};

	return (
		<>
			<Group separator="hide" header={<Header size="s">Списки</Header>}>
				<SimpleCell
					Component="label"
					subtitle="Показывать списки без описаний"
					multiline
					after={
						<Switch
							checked={settings.compactList}
							disabled={disabled}
							aria-label="Компактный список"
							onChange={event => update({ compactList: event.target.checked })}
						/>
					}
				>
					Компактный список
				</SimpleCell>
				<FormItem top="Списки по умолчанию" htmlFor={filterId}>
					<Select
						id={filterId}
						value={settings.defaultFilter}
						disabled={disabled}
						options={[
							{ value: "all", label: "Все списки" },
							{ value: "mine", label: "Личные списки" },
							{ value: "shared", label: "Общие списки" },
						]}
						onChange={event => {
							const value = event.target.value;
							if (value === "all" || value === "mine" || value === "shared") {
								update({ defaultFilter: value });
							}
						}}
					/>
				</FormItem>
			</Group>
			<Group separator="hide">
				<Footer>
					{settingsStatus === "loading" &&
						"Загружаем сохранённые настройки из VK Storage."}
					{settingsStatus === "ready" &&
						"Изменения применяются сразу и автоматически сохраняются в VK Storage."}
					{settingsStatus === "error" &&
						"Последние значения применены локально. Проверьте уведомление об ошибке VK Storage."}
				</Footer>
			</Group>
		</>
	);
}
