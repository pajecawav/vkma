import { useEffect, useState, type ReactNode } from "react";
import { expired, type ApiToken } from "../lib/sandbox-call.ts";
import styles from "./ParamsEditor.module.css";

// Background tabs can suspend timers, so dispatch checks the deadline again.
export function useTokenExpired(token?: ApiToken) {
	const [, tick] = useState(0);
	const deadline = token?.expiresAt;
	useEffect(() => {
		if (deadline === undefined) {
			return;
		}
		let timer: ReturnType<typeof setTimeout>;
		function schedule(at: number) {
			const remaining = at - Date.now();
			if (remaining <= 0) {
				tick(n => n + 1);
			} else {
				timer = setTimeout(() => schedule(at), Math.min(remaining, 2_147_483_647));
			}
		}
		schedule(deadline);
		return () => clearTimeout(timer);
	}, [deadline]);
	return expired(token);
}

export function TokenInfo({
	token,
	ru,
	children,
}: {
	token: ApiToken;
	ru?: boolean;
	children?: ReactNode;
}) {
	const rights =
		token.granted === undefined
			? ru
				? "Права не указаны"
				: "Scopes unknown"
			: token.granted || (ru ? "Без дополнительных прав" : "No extra permissions");
	const date =
		token.expiresAt &&
		new Date(token.expiresAt).toLocaleString(ru ? "ru-RU" : "en-GB", {
			dateStyle: "short",
			timeStyle: "short",
		});
	const expiry = expired(token)
		? ru
			? "Токен истёк"
			: "Token expired"
		: date
			? `${ru ? "До" : "Expires"} ${date}`
			: ru
				? "Срок не указан"
				: "Expiry unknown";
	const info = (
		<>
			{rights} · {expiry}
		</>
	);
	return children ? (
		<details className={styles.token} open={expired(token) || undefined}>
			<summary>
				{info} · {ru ? "Обновить" : "Renew"}
			</summary>
			{children}
		</details>
	) : (
		<span className={styles.token}>{info}</span>
	);
}
