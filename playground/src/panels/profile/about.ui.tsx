import { useNavigator } from "@vkma.dev/router/preset";
import {
	Box,
	Cell,
	CellButton,
	Footer,
	Group,
	Header,
	PanelHeader,
	PanelHeaderBack,
	Text,
	Title,
} from "@vkontakte/vkui";
import type { ReactElement } from "react";
import { showListsTour } from "../../bridge-actions";
import { settingsModal } from "../../overlays";

interface ChecklistItem {
	href: string;
	title: string;
	description: string;
	freshTab?: boolean;
}

const PANEL_SCENARIOS: ChecklistItem[] = [
	{
		href: "#/",
		title: "Мои списки",
		description: "Корневой экран и фильтры «Личные» / «Общие».",
	},
	{
		href: "#/list/trip?tasks=done",
		title: "Готовые дела в поездке",
		description: "Параметр tasks=done выбирает вкладку при открытии ссылки.",
	},
	{
		href: "#/list/trip/task/stay",
		title: "Редактирование дела",
		description:
			"Измените заметку и нажмите «Назад», чтобы проверить защиту от потери черновика.",
	},
];

const OVERLAY_SCENARIOS: ChecklistItem[] = [
	{
		href: "#/list/trip/members/share",
		title: "Вложенная модалка по прямой ссылке",
		description:
			"В новой вкладке нажимайте «Назад»: ссылка → участники → список дел → мои списки.",
		freshTab: true,
	},
	{
		href: "#/list/trip/add",
		title: "Добавление дела",
		description: "Прямая ссылка открывает форму поверх списка.",
	},
	{
		href: "#/invitation/expired",
		title: "Перенаправление из beforeLoad",
		description: "Истёкшее приглашение заменяется списком с уведомлением.",
	},
	{
		href: "#/nowhere",
		title: "Неизвестный маршрут",
		description: "Проверка VKUI NotFound вместо fallback на первый story.",
	},
];

function ScenarioLinks({ items }: { items: ChecklistItem[] }): ReactElement {
	return (
		<>
			{items.map(item => (
				<Cell
					key={item.href}
					Component="a"
					href={item.href}
					target={item.freshTab ? "_blank" : undefined}
					rel={item.freshTab ? "noopener" : undefined}
					chevron="always"
					multiline
					subtitle={`${item.href} — ${item.description}`}
				>
					{item.title}
				</Cell>
			))}
		</>
	);
}

export default function AboutPanel(): ReactElement {
	const navigator = useNavigator();

	return (
		<>
			<PanelHeader
				delimiter="none"
				before={<PanelHeaderBack onClick={() => navigator.back()} />}
			>
				О приложении
			</PanelHeader>
			<Group separator="hide">
				<Box style={{ display: "grid", gap: 8, padding: 20 }}>
					<Title level="2">Списки</Title>
					<Text>
						Мини-приложение на VKUI и маршрутизаторе VKMA. Можно вести свои дела,
						открывать общие списки и пробовать действия VK.
					</Text>
				</Box>
			</Group>
			<Group separator="hide">
				<CellButton
					subtitle="Короткое знакомство со списками"
					onClick={() => void showListsTour()}
				>
					Посмотреть тур
				</CellButton>
				<Cell Component="a" href="#/about?debug=1" chevron="always">
					Открыть отладку хоста
				</Cell>
			</Group>
			<Group
				separator="hide"
				header={
					<Header size="m" subtitle="Каждая строка открывает отдельный сценарий">
						Ручной чеклист
					</Header>
				}
			>
				<ScenarioLinks items={PANEL_SCENARIOS} />
			</Group>
			<Group separator="hide" header={<Header size="s">Оверлеи, guard и ошибки</Header>}>
				<ScenarioLinks items={OVERLAY_SCENARIOS} />
				<Cell
					Component="a"
					href="#/about?modal=settings"
					chevron="always"
					multiline
					subtitle="Открывается поверх любого экрана и сохраняет реальные настройки."
					onClick={event => {
						if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
							return;
						}
						event.preventDefault();
						void navigator.showGlobalModal(settingsModal);
					}}
				>
					Глобальные настройки
				</Cell>
			</Group>
			<Group separator="hide">
				<Footer>
					Для полной проверки также используйте системную кнопку назад и swipe-back на
					устройстве.
				</Footer>
			</Group>
		</>
	);
}
