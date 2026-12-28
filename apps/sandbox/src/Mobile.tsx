import bridge from "@vkma.dev/bridge";
import { Icon20SmartphoneOutline } from "@vkontakte/icons";
import { Button, Flex, Placeholder, Subhead } from "@vkontakte/vkui";
import { lazy, Suspense, useContext, useState } from "react";
import { encodeCall, isShareable } from "./call";
import { Sheet } from "./Controls";
import { describeError } from "./Editor";
import { PresetContext } from "./Library";
import { appUrl } from "./runtime";

const QR = lazy(async () => ({ default: (await import("qrcode.react")).QRCodeSVG }));

export function Mobile() {
	const { call } = useContext(PresetContext)!;
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [sent, setSent] = useState(false);
	const encoded = call && isShareable(call) ? encodeCall(call) : "";
	const fragment = `call=${encoded}`;
	const url = `${appUrl}#${fragment}`;
	async function send() {
		setBusy(true);
		setError("");
		try {
			await bridge.send("VKWebAppSendToClient", { fragment }, { timeout: 10000 });
			setSent(true);
		} catch (reason) {
			setError(describeError(reason));
		} finally {
			setBusy(false);
		}
	}
	return (
		<Sheet title="Открыть на телефоне">
			{!encoded ? (
				<Placeholder>Нет доступной ссылки на запрос.</Placeholder>
			) : (
				<>
					<Flex direction="column" align="center" gap={8}>
						<code>{call?.name}</code>
						{url.length <= 2953 ? (
							<Suspense fallback={<Placeholder>Подготовка QR-кода…</Placeholder>}>
								<QR
									value={url}
									size={320}
									level="L"
									marginSize={4}
									title="QR-код запроса"
									style={{ maxWidth: "100%", height: "auto" }}
								/>
							</Suspense>
						) : (
							<Placeholder>Запрос слишком длинный для QR-кода.</Placeholder>
						)}
						<Subhead className="muted">
							Ссылка откроет запрос в VK без выполнения.
						</Subhead>
					</Flex>
					{!bridge.isWebView() && (
						<Button
							size="l"
							before={<Icon20SmartphoneOutline />}
							disabled={busy || sent}
							loading={busy}
							onClick={() => void send()}
						>
							{sent ? "Отправлено" : "Отправить в VK"}
						</Button>
					)}
					{error && (
						<span className="failure" role="alert">
							{error}
						</span>
					)}
				</>
			)}
		</Sheet>
	);
}
