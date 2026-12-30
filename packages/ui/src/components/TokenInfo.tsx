import { Popover } from "@base-ui/react/popover";
import { useEffect, useId, useState } from "react";
import { useI18n } from "../i18n.tsx";
import { expired, type ApiToken } from "../lib/sandbox-call.ts";
import { CheckIcon, ChevronIcon } from "./icons.tsx";
import { ScopeOptions } from "./ScopeOptions.tsx";
import styles from "./ParamsEditor.module.css";
import menu from "./TokenMenu.module.css";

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

function tokenDetails(token: ApiToken, ru: boolean) {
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
	return { rights, expiry };
}

export function TokenInfo({ token, ru = false }: { token: ApiToken; ru?: boolean }) {
	const { rights, expiry } = tokenDetails(token, ru);
	return (
		<span className={styles.token}>
			{rights} · {expiry}
		</span>
	);
}

export function TokenMenu({
	token,
	local,
	attached,
	pending,
	acquire,
	forget,
}: {
	token?: ApiToken;
	local: boolean;
	attached: boolean;
	pending: boolean;
	acquire: (scope: string) => void;
	forget: () => void;
}) {
	const { locale, t } = useI18n();
	const [open, setOpen] = useState(false);
	const [scope, setScope] = useState(token?.scope ?? "");
	const id = useId();
	const details = token && tokenDetails(token, locale === "ru");
	const title = local ? t.okToken : t.token;
	const label = token ? t.renew : local ? t.getOkToken : t.getToken;
	const stale = expired(token);
	return (
		<Popover.Root open={open} onOpenChange={setOpen}>
			{stale && (
				<span className={menu.expired} role="status">
					{t.tokenExpired}
				</span>
			)}
			<Popover.Trigger
				className={menu.trigger}
				data-testid="token-menu"
				aria-label={attached ? (local ? t.okAttached : t.attached) : undefined}
			>
				{attached && <CheckIcon className={menu.check} size={15} />}
				{token && !stale ? title : label}
				<ChevronIcon className={menu.chevron} size={13} />
			</Popover.Trigger>
			<Popover.Portal>
				<Popover.Positioner
					className={menu.positioner}
					side="top"
					sideOffset={4}
					collisionPadding={8}
				>
					<Popover.Popup
						className={menu.popup}
						aria-label={title}
						onPaste={event => event.stopPropagation()}
						onKeyDown={event => {
							if (event.key === "Enter") {
								event.stopPropagation();
							}
						}}
					>
						{details && (
							<div className={menu.details}>
								<div>{details.rights}</div>
								<div>{details.expiry}</div>
							</div>
						)}
						<form
							className={menu.form}
							onSubmit={event => {
								event.preventDefault();
								if (!pending) {
									setOpen(false);
									acquire(scope);
								}
							}}
						>
							<input
								data-testid="token-scope"
								aria-label={t.tokenScope}
								list={id}
								placeholder="scope"
								value={scope}
								onChange={event => setScope(event.target.value)}
							/>
							<ScopeOptions id={id} value={scope} />
							<button
								type="submit"
								data-testid={local ? "get-ok-token" : "get-token"}
								disabled={pending}
							>
								{label}
							</button>
						</form>
						{token && (
							<button
								type="button"
								className={menu.forget}
								data-testid="forget-token"
								disabled={pending}
								onClick={forget}
							>
								{t.forget}
							</button>
						)}
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}
