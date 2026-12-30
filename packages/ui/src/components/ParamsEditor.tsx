import {
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	type ReactNode,
	type TextareaHTMLAttributes,
} from "react";
import type { Completion } from "../lib/params-schema.ts";
import styles from "./ParamsEditor.module.css";

/** Retain the host's native textarea (including VKUI, IME and mobile selection). */
export function ParamsEditor({
	name,
	value,
	onChange,
	ru = false,
	token,
	children,
}: {
	name: string;
	value: string;
	onChange: (text: string) => void;
	ru?: boolean;
	token?: ReactNode;
	children: (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => ReactNode;
}) {
	const [assist, setAssist] = useState<typeof import("../lib/params-schema.ts")>();
	useEffect(() => {
		// Neither the catalogue nor the tolerant parser is required to send.
		void import("../lib/params-schema.ts").then(setAssist).catch(() => {});
	}, []);
	const [vk, setVk] =
		useState<typeof import("@vkma.dev/api-schema/catalogue").methodParameters>();
	const [ok, setOk] =
		useState<typeof import("@vkma.dev/ok-api-schema/catalogue").methodParameters>();
	const api = useMemo(() => assist?.apiContext(name, value), [assist, name, value]);
	const local = api?.local;
	useEffect(() => {
		if (local === true && !ok) {
			void import("@vkma.dev/ok-api-schema/catalogue")
				.then(data => setOk(data.methodParameters))
				.catch(() => {});
		} else if (local === false && !vk) {
			void import("@vkma.dev/api-schema/catalogue")
				.then(data => setVk(data.methodParameters))
				.catch(() => {});
		}
	}, [local, vk, ok]);
	const schema = useMemo(
		() => (api ? assist?.apiSchema(api, vk, ok) : assist?.methodSchema(name)),
		[api, vk, ok, assist, name],
	);
	const help = useMemo(
		() => schema && assist?.schemaHelp(schema, value, ru),
		[assist, schema, value, ru],
	);
	const id = useId();
	const [expanded, setExpanded] = useState(false);
	const fields = help && help.fields.length > 0;
	const root = useRef<HTMLDivElement | null>(null);
	const [selection, setSelection] = useState<Completion>();
	const [menu, setMenu] = useState<{
		value: string;
		name: string;
		cursor: number;
		explicit: boolean;
	}>();
	const [index, setIndex] = useState(-1);
	// Compute from the latest draft. A lazy catalogue can arrive after the
	// first keystroke or after the user has switched services.
	const options = useMemo(
		() =>
			menu?.value === value && menu.name === name && assist
				? assist.completions(schema ?? {}, value, menu.cursor, menu.explicit)
				: [],
		[menu, value, name, assist, schema],
	);
	const active = options[index];
	function suggest(field: HTMLTextAreaElement, explicit = false) {
		setIndex(-1);
		if (!explicit && field.selectionStart !== field.selectionEnd) {
			setMenu(undefined);
			return;
		}
		setMenu({ value: field.value, name, cursor: field.selectionStart, explicit });
	}
	function pick(item: Completion) {
		const next = value.slice(0, item.from) + item.insert + value.slice(item.to);
		// After inserting a placeholder for an enum or boolean, immediately
		// offer its values, including on touch keyboards without Ctrl+Space.
		setMenu(
			item.detail
				? { value: next, name, cursor: item.from + item.start, explicit: true }
				: undefined,
		);
		setIndex(-1);
		setSelection(item);
		onChange(next);
	}
	useLayoutEffect(() => {
		if (selection) {
			const input = root.current?.querySelector("textarea");
			input?.focus();
			input?.setSelectionRange(
				selection.from + selection.start,
				selection.from + selection.end,
			);
		}
	}, [selection]);
	return (
		<div ref={root} className={styles.editor}>
			{children({
				value,
				rows: 6,
				autoCapitalize: "none",
				autoCorrect: "off",
				spellCheck: false,
				"aria-autocomplete": "list",
				"aria-controls": options.length ? id : undefined,
				"aria-activedescendant": active ? `${id}-${index}` : undefined,
				"aria-describedby": help?.warning ? `${id}-warning` : undefined,
				onChange: event => {
					onChange(event.currentTarget.value);
					if (!(event.nativeEvent as InputEvent).isComposing) {
						suggest(event.currentTarget);
					}
				},
				onClick: event => suggest(event.currentTarget),
				onBlur: () => setMenu(undefined),
				onCompositionStart: () => setMenu(undefined),
				onKeyDown: event => {
					if (event.nativeEvent.isComposing) {
						return;
					}
					if (event.ctrlKey && event.code === "Space") {
						event.preventDefault();
						suggest(event.currentTarget, true);
					} else if (
						options.length &&
						!event.ctrlKey &&
						!event.metaKey &&
						!event.shiftKey &&
						!event.altKey
					) {
						if (event.key === "ArrowDown" || event.key === "ArrowUp") {
							event.preventDefault();
							const next =
								event.key === "ArrowDown"
									? (index + 1) % options.length
									: (index <= 0 ? options.length : index) - 1;
							setIndex(next);
							document
								.getElementById(`${id}-${next}`)
								?.scrollIntoView({ block: "nearest" });
						} else if ((event.key === "Enter" && active) || event.key === "Tab") {
							event.preventDefault();
							pick(active ?? options[0]!);
						} else {
							if (event.key === "Escape") {
								event.preventDefault();
							}
							setMenu(undefined);
						}
					} else {
						setMenu(undefined);
					}
				},
			})}
			{options.length > 0 && (
				<div
					className={styles.menu}
					role="listbox"
					id={id}
					aria-label={ru ? "Подсказки" : "Suggestions"}
				>
					{options.map((item, i) => (
						<button
							key={item.label}
							id={`${id}-${i}`}
							type="button"
							role="option"
							aria-selected={index === i}
							tabIndex={-1}
							onMouseDown={event => event.preventDefault()}
							onClick={() => pick(item)}
						>
							<code>{item.label}</code>
							<span>{item.detail}</span>
						</button>
					))}
				</div>
			)}
			{help?.warning && (
				<div role="status" id={`${id}-warning`} className={styles.warning}>
					{help.warning}
				</div>
			)}
			{(fields || token) && (
				<div className={styles.tools}>
					{fields && (
						<button
							type="button"
							className={styles.toggle}
							aria-expanded={expanded}
							onClick={() => setExpanded(!expanded)}
						>
							{help.nested ? "params" : ru ? "Поля" : "Fields"} ({help.fields.length})
						</button>
					)}
					{token}
					{fields && <span>Ctrl + Space</span>}
				</div>
			)}
			{fields && expanded && (
				<div className={styles.fields}>
					<div>
						{ru ? "Переменные запуска: введите " : "Launch variables: type "}
						<code>{"{{vk_"}</code>
					</div>
					{help.fields.map(field => (
						<div key={field.key}>
							{assist &&
							help.value &&
							typeof help.value === "object" &&
							!Array.isArray(help.value) &&
							!Object.hasOwn(help.value, field.key) ? (
								<button
									type="button"
									onClick={() =>
										pick(assist.appendField(value, field, help.nested))
									}
								>
									+ <code>{field.key}</code>
								</button>
							) : (
								<code>{field.key}</code>
							)}
							<code>: {field.type}</code>
							{field.required && <strong> {ru ? "обязательно" : "required"}</strong>}
							{field.description && <div>{field.description}</div>}
						</div>
					))}
				</div>
			)}
		</div>
	);
}
