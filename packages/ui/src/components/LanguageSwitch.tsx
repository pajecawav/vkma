import { useI18n } from "../i18n.tsx";
import { IconButton } from "./IconButton.tsx";

export function LanguageSwitch({ menu = false }: { menu?: boolean }) {
	const { locale, setLocale } = useI18n();
	const next = locale === "ru" ? "en" : "ru";
	const label = next === "en" ? "Switch to English" : "Переключить на русский";
	const change = () => setLocale(next);
	return menu ? (
		<button
			type="button"
			lang={next}
			className="w-full rounded-md px-2 py-1.5 text-left text-xs font-medium hover:bg-neutral-100 dark:hover:bg-neutral-800"
			onClick={change}
		>
			{label}
		</button>
	) : (
		<IconButton data-testid="language-switch" lang={next} label={label} onClick={change}>
			<span className="text-xs font-semibold">{next.toUpperCase()}</span>
		</IconButton>
	);
}
