import * as v from "valibot";

interface Person {
	name: string;
}

const PEOPLE: Record<string, Person> = {
	me: { name: "Вы" },
	anna: { name: "Аня Смирнова" },
	boris: { name: "Борис Кузнецов" },
	vera: { name: "Вера Лебедева" },
	gleb: { name: "Глеб Морозов" },
};

export function personOf(id: string): Person {
	return PEOPLE[id] ?? { name: "Участник списка" };
}

const taskSchema = v.object({
	id: v.string(),
	title: v.string(),
	note: v.string(),
	done: v.boolean(),
});

const listSchema = v.object({
	id: v.string(),
	title: v.string(),
	description: v.string(),
	ownerId: v.string(),
	memberIds: v.array(v.string()),
	tasks: v.array(taskSchema),
});

const invitationSchema = v.object({
	id: v.string(),
	title: v.string(),
	fromId: v.string(),
	note: v.string(),
	status: v.picklist(["pending", "accepted", "declined"]),
});

export const localDataSchema = v.object({
	lists: v.array(listSchema),
	invitations: v.array(invitationSchema),
});

export type Task = v.InferOutput<typeof taskSchema>;
export type TaskInput = Pick<Task, "title" | "note">;
export type TaskList = v.InferOutput<typeof listSchema>;
export type ListInput = Pick<TaskList, "title" | "description">;
export type Invitation = v.InferOutput<typeof invitationSchema>;
export type InvitationStatus = Invitation["status"];

export const INITIAL_LISTS: TaskList[] = [
	{
		id: "trip",
		title: "Поездка в Карелию",
		description: "Всё, что нужно успеть до пятницы. Выезжаем вечерним поездом.",
		ownerId: "me",
		memberIds: ["me", "anna", "boris"],
		tasks: [
			{
				id: "tickets",
				title: "Купить билеты на поезд",
				note: "Поезд в 19:45 с Ладожского вокзала. Проверить, чтобы места были рядом.",
				done: true,
			},
			{
				id: "stay",
				title: "Подтвердить бронь домика",
				note: "Уточнить у хозяев, можно ли заехать после 22:00.",
				done: false,
			},
			{ id: "packing", title: "Собрать аптечку", note: "", done: false },
			{
				id: "map",
				title: "Скачать карту без интернета",
				note: "Сохранить маршрут от вокзала до домика.",
				done: false,
			},
		],
	},
	{
		id: "groceries",
		title: "Продукты",
		description: "На ужин и завтраки до конца недели.",
		ownerId: "me",
		memberIds: ["me"],
		tasks: [
			{ id: "tomatoes", title: "Помидоры", note: "Для пасты.", done: false },
			{ id: "bread", title: "Хлеб", note: "", done: false },
			{ id: "milk", title: "Овсяное молоко", note: "", done: true },
		],
	},
	{
		id: "housewarming",
		title: "Новоселье у Веры",
		description: "Готовимся вместе к субботе.",
		ownerId: "vera",
		memberIds: ["vera", "me", "anna"],
		tasks: [
			{ id: "playlist", title: "Собрать плейлист", note: "", done: true },
			{
				id: "cake",
				title: "Забрать торт",
				note: "В пекарне на углу после 14:00.",
				done: false,
			},
		],
	},
];

export const INITIAL_INVITATIONS: Invitation[] = [
	{
		id: "picnic",
		title: "Пикник в парке",
		fromId: "gleb",
		note: "Давай запишем, кто что принесёт. Я возьму плед и термос.",
		status: "pending",
	},
	{
		id: "expired",
		title: "Подарок для Бори",
		fromId: "anna",
		note: "Список уже закрыт для новых участников.",
		status: "declined",
	},
];
