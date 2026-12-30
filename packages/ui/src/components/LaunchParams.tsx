import { sensitiveField } from "@vkma.dev/protocol";
import { useState, type ReactElement } from "react";
import { useI18n } from "../i18n.tsx";
import { copyText } from "../lib/clipboard.ts";
import { SENSITIVE_PARAMS } from "../lib/sensitive.ts";
import { CheckIcon, CopyIcon, CrossIcon, EyeIcon, EyeOffIcon } from "./icons.tsx";
import { Tooltip } from "./Tooltip.tsx";
import styles from "./LaunchParams.module.css";

type Props = {
	params: Record<string, string>;
	write?: (text: string) => Promise<boolean>;
	/** Sandbox uses VKUI and its own tooltip provider. */
	renderTooltip?: (label: string, button: ReactElement) => ReactElement;
};

function panelTooltip(label: string, button: ReactElement) {
	return <Tooltip content={label}>{button}</Tooltip>;
}

function Field({
	name,
	value,
	write = copyText,
	renderTooltip = panelTooltip,
}: Omit<Props, "params"> & {
	name: string;
	value: string;
}) {
	const { t } = useI18n();
	const [revealed, setRevealed] = useState(false);
	const [copied, setCopied] = useState<boolean>();
	const sensitive = SENSITIVE_PARAMS.has(name) || sensitiveField(name);
	const reveal = `${revealed ? t.hideParam : t.showParam} ${name}`;
	const label = copied === undefined ? `${t.copyParam} ${name}` : copied ? t.copied : t.copyError;
	const Icon = copied === undefined ? CopyIcon : copied ? CheckIcon : CrossIcon;
	const Eye = revealed ? EyeOffIcon : EyeIcon;
	return (
		<div className={styles.row}>
			<dt>{name}</dt>
			<dd>
				<code>{sensitive && !revealed ? "•••••" : value}</code>
				{sensitive &&
					renderTooltip(
						reveal,
						<button
							type="button"
							aria-label={reveal}
							onClick={() => setRevealed(!revealed)}
						>
							<Eye size={15} />
						</button>,
					)}
				{renderTooltip(
					label,
					<button
						type="button"
						aria-label={label}
						onBlur={() => setCopied(undefined)}
						onMouseLeave={() => setCopied(undefined)}
						onClick={async () => setCopied(await write(value))}
					>
						<Icon size={15} />
					</button>,
				)}
			</dd>
		</div>
	);
}

export function LaunchParams({ params, ...actions }: Props) {
	const { t } = useI18n();
	const entries = Object.entries(params).toSorted(([a], [b]) => a.localeCompare(b));
	return entries.length ? (
		<dl className={styles.fields}>
			{entries.map(([name, value]) => (
				<Field key={name} name={name} value={value} {...actions} />
			))}
		</dl>
	) : (
		<p>{t.noLaunch}</p>
	);
}
