import bridge from "@vkma.dev/bridge";
import { errorText, showNotice } from "./store";

export async function shareList(id: string): Promise<boolean> {
	const url = new URL(window.location.href);
	url.search = "";
	url.hash = `/list/${encodeURIComponent(id)}`;
	try {
		await bridge.send("VKWebAppShare", { link: url.href });
		showNotice("Ссылка на список отправлена");
		return true;
	} catch (error) {
		showNotice(`Поделиться не удалось: ${errorText(error)}`);
		return false;
	}
}

export async function showInviteBox(): Promise<boolean> {
	try {
		await bridge.send("VKWebAppShowInviteBox", {});
		showNotice("Приглашения отправлены");
		return true;
	} catch (error) {
		showNotice(`Приглашение отменено или недоступно: ${errorText(error)}`);
		return false;
	}
}

export async function showListsTour(): Promise<void> {
	try {
		const result = await bridge.send("VKWebAppShowSlidesSheet", {
			slides: [
				{
					title: "Соберите всё в списке",
					subtitle: "Запишите дела и отмечайте выполненное.",
					media: { type: "image", url: "https://vk.ru/images/camera_200.png" },
				},
				{
					title: "Позовите друзей",
					subtitle: "Поделитесь демо-списком или отправьте приглашение в VK.",
					media: { type: "image", url: "https://vk.ru/images/camera_200.png" },
				},
			],
		});
		showNotice(result.action === "confirm" ? "Тур завершён" : "Тур закрыт");
	} catch (error) {
		showNotice(`Тур недоступен: ${errorText(error)}`);
	}
}

export async function addAppToFavorites(): Promise<boolean> {
	try {
		await bridge.send("VKWebAppAddToFavorites", {});
		showNotice("«Списки» добавлены в избранное VK");
		return true;
	} catch (error) {
		showNotice(`В избранное не добавлено: ${errorText(error)}`);
		return false;
	}
}
