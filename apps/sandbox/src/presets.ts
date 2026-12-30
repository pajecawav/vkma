import bridge from "@vkma.dev/bridge";
import {
	API_VERSION,
	isObject,
	blockedField,
	parseCall,
	okMethod,
	okStub,
	localTokenSlot,
	type Call,
} from "./call";
import { appId, appUrl, launch, serviceParams } from "./runtime";

export interface Preset extends Call {
	title: string;
	key: string;
}

export type Example = Call & { title: string };
const example = (title: string, method: string, params: Call["params"] = {}): Example => ({
	title,
	name: `VKWebApp${method}`,
	params,
});
const group_id = Number(launch.get("vk_group_id")) || 1;
const images = [
	"https://vkma.dev/og.png",
	"https://inspect.vkma.dev/og.png",
	"https://vkma.dev/apple-touch-icon.png",
];

// VKMA Test Tool 2.5.1 groups. Keep even methods outside our catalogue:
// the sandbox can exercise older clients and experimental handlers too.
export const examples = {
	Основные: [
		example("Показать изображения", "ShowImages", { images, start_index: 0 }),
		example("Версия клиента", "GetClientVersion"),
		example("Конфигурация VK", "GetConfig"),
		example("Параметры запуска", "GetLaunchParams"),
		example("Информация о пользователе", "GetUserInfo"),
		example("Профиль по vk_user_id", "GetUserInfo", { user_id: "{{vk_user_id}}" }),
		example("Запросить доступ", "GetAuthToken", { app_id: appId, scope: "wall" }),
		example("Вызвать users.get", "CallAPIMethod", {
			method: "users.get",
			params: { user_ids: "1,2,3", v: API_VERSION, access_token: "" },
		}),
		example("Токен сообщества", "GetCommunityToken", {
			app_id: appId,
			group_id,
			scope: "wall",
		}),
		example("Электронная почта", "GetEmail"),
		example("Номер телефона", "GetPhoneNumber"),
		example("Публикация на стене", "ShowWallPostBox", { message: "Привет из VKMA Sandbox!" }),
		example("Поделиться приложением", "Share", { link: appUrl }),
		example("Изменить фрагмент адреса", "SetLocation", { location: "test" }),
		example("Отправить данные", "SendPayload", {
			group_id,
			payload: { text: "Привет!", key: "value" },
		}),
		example("Геолокация", "GetGeodata"),
	],
	Одноклассники: [
		example("Получить токен ОК", "GetAuthToken", {
			app_id: appId,
			scope: "",
			append_local: true,
		}),
		example("Профиль в ОК", "GetUserInfo", { use_local: true }),
		example("Вызвать users.getCurrentUser", "CallAPIMethod", okStub(localTokenSlot)),
		{
			title: "Вызвать с application_key",
			name: okMethod,
			params: {
				method: "users.getCurrentUser",
				params: { application_key: "", access_token: localTokenSlot, format: "json" },
			},
		},
	],
	Сообщества: [
		example("Информация о сообществе", "GetGroupInfo", { group_id }),
		example("Вступить в сообщество", "JoinGroup", { group_id }),
		example("Выйти из сообщества", "LeaveGroup", { group_id }),
	],
	Мессенджер: [example("Добавить в чат", "AddToChat", { action_title: "Показать погоду" })],
	Истории: [
		example("Опубликовать историю", "ShowStoryBox", {
			background_type: "image",
			url: images[0],
		}),
		example("Подписаться на историю", "SubscribeStoryApp", {
			story_owner_id: 1,
			story_id: 145,
			access_key: "",
			sticker_id: 5,
		}),
	],
	Хранилище: [
		example("Прочитать тему", "StorageGet", { keys: ["theme", "language", "notifications"] }),
		example("Список ключей", "StorageGetKeys", { count: 20, offset: 0 }),
		example("Сохранить тему", "StorageSet", { key: "theme", value: "dark" }),
	],
	Виброотклик: [
		example("Удар", "TapticImpactOccurred", { style: "heavy" }),
		example("Уведомление", "TapticNotificationOccurred", { type: "error" }),
		example("Смена выбора", "TapticSelectionChanged"),
	],
	Фонарик: [
		example("Состояние фонарика", "FlashGetInfo"),
		example("Яркость фонарика", "FlashSetLevel", { level: 1 }),
	],
	Реклама: [
		example("Пиксель ретаргетинга", "RetargetingPixel", {
			pixel_code: "",
			event: "click-to-button",
		}),
		example("Получить рекламу", "GetAds"),
	],
	Другое: [
		example("Открыть QR", "OpenQR"),
		example("Сканер QR-кодов", "OpenCodeReader"),
		example("Друзья", "GetFriends"),
		example("Добавить в избранное", "AddToFavorites"),
		example("Разрешить уведомления", "AllowNotifications"),
		example("Разрешить сообщения сообщества", "AllowMessagesFromGroup", {
			group_id,
			key: "sandbox",
		}),
		example("Добавить в сообщество", "AddToCommunity"),
		example("Прокрутить страницу", "Scroll", { top: 1, speed: 600 }),
		example("Изменить размер окна", "ResizeWindow", { width: 800, height: 1000 }),
		example("Открыть контакты", "OpenContacts"),
		example("Скопировать текст", "CopyText", { text: "Привет, VK!" }),
		example("Добавить на главный экран", "ToHomeScreen"),
		example("Проверить ярлык", "ToHomeScreenInfo"),
		example("Открыть мини-приложение", "OpenApp", { app_id: appId }),
		example("Закрыть приложение", "Close", { status: "success" }),
	],
};

const prefix = "vkma_sandbox_v1_";
const options = { timeout: 5000 };

function readPreset(key: string, value: string): Preset | undefined {
	try {
		const data: unknown = JSON.parse(value);
		if (key.startsWith(prefix) && isObject(data) && typeof data.title === "string") {
			return { key, title: data.title, ...parseCall(data.name, data.params) };
		}
	} catch {
		// One malformed or truncated record shouldn't hide other presets.
	}
}

export async function loadRemote() {
	const result: Preset[] = [];
	for (let offset = 0; offset < 1000; offset += 100) {
		const { keys } = await bridge.send(
			"VKWebAppStorageGetKeys",
			{ count: 100, offset, ...serviceParams() },
			options,
		);
		const own = keys.filter(key => key.startsWith(prefix));
		if (own.length) {
			const data = await bridge.send(
				"VKWebAppStorageGet",
				{ keys: own, ...serviceParams() },
				options,
			);
			for (const { key, value } of data.keys) {
				const preset = readPreset(key, value);
				if (preset) {
					result.push(preset);
				}
			}
		}
		if (keys.length < 100) {
			break;
		}
	}
	return result;
}

export function newPreset(call: Call, title: string): Preset {
	return { ...call, title: title.trim(), key: prefix + crypto.randomUUID() };
}

export async function writePreset(preset: Preset, remove: boolean) {
	const { key, title, name, params } = preset;
	const value = remove ? "" : JSON.stringify({ title, name, params });
	const blocked = !remove && blockedField({ name, params });
	if (blocked) {
		throw new Error(
			`Уберите закрытые данные или параметры URL из ${blocked} перед сохранением`,
		);
	}
	if (value.length > 2236) {
		throw new Error("Пресет длиннее 2236 символов. Сократите параметры для VK Storage.");
	}
	const response = await bridge.send(
		"VKWebAppStorageSet",
		{ key, value, ...serviceParams() },
		options,
	);
	if (!response.result) {
		throw new Error("VK Storage не подтвердил запись");
	}
}
