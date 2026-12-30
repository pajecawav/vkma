import { sensitiveField } from "@vkma.dev/protocol";
import { useState } from "react";
import { useI18n } from "../i18n.tsx";
import { copyText } from "../lib/clipboard.ts";
import { SENSITIVE_PARAMS } from "../lib/sensitive.ts";
import { CheckIcon, CopyIcon, CrossIcon, EyeIcon, EyeOffIcon } from "./icons.tsx";
import styles from "./LaunchParams.module.css";

type Props = {
	params: Record<string, string>;
	write?: (text: string) => Promise<boolean>;
};

function Field({
	name,
	value,
	write = copyText,
}: {
	name: string;
	value: string;
	write?: Props["write"];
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
				{sensitive && (
					<button
						type="button"
						aria-label={reveal}
						title={reveal}
						onClick={() => setRevealed(!revealed)}
					>
						<Eye size={15} />
					</button>
				)}
				<button
					type="button"
					title={label}
					aria-label={label}
					onBlur={() => setCopied(undefined)}
					onMouseLeave={() => setCopied(undefined)}
					onClick={async () => setCopied(await write(value))}
				>
					<Icon size={15} />
				</button>
			</dd>
		</div>
	);
}

export function LaunchParams({ params, write }: Props) {
	const { t } = useI18n();
	const entries = Object.entries(params).toSorted(([a], [b]) => a.localeCompare(b));
	return entries.length ? (
		<dl className={styles.fields}>
			{entries.map(([name, value]) => (
				<Field key={name} name={name} value={value} write={write} />
			))}
		</dl>
	) : (
		<p>{t.noLaunch}</p>
	);
}
