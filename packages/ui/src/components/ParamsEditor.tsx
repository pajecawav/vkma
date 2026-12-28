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
	children,
}: {
	name: string;
	value: string;
	onChange: (text: string) => void;
	ru?: boolean;
	children: (props: TextareaHTMLAttributes<HTMLTextAreaElement>) => ReactNode;
}) {
	const [assist, setAssist] = useState<typeof import("../lib/params-schema.ts")>();
	useEffect(() => {
		// Neither the catalogue nor the tolerant parser is required to send.
		void import("../lib/params-schema.ts").then(setAssist).catch(() => {});
	}, []);
	const [methods, setMethods] =
		useState<typeof import("@vkma.dev/api-schema/catalogue").methodParameters>();
	const api = name.trim() === "VKWebAppCallAPIMethod";
	useEffect(() => {
		if (api && !methods) {
			void import("@vkma.dev/api-schema/catalogue")
				.then(data => setMethods(data.methodParameters))
				.catch(() => {});
		}
	}, [api, methods]);
	const schema = useMemo(
		() => (api && methods ? assist?.apiSchema(value, methods) : assist?.methodSchema(name)),
		[api, methods, assist, name, value],
	);
	const help = useMemo(
		() => schema && assist?.schemaHelp(schema, value, ru),
		[assist, schema, value, ru],
	);
	const id = useId();
	const root = useRef<HTMLDivElement | null>(null);
	const [selection, setSelection] = useState<Completion>();
	const [menu, setMenu] = useState<{ value: string; name: string; options: Completion[] }>();
	const [index, setIndex] = useState(-1);
	const options = menu?.value === value && menu.name === name ? menu.options : [];
	const active = options[index];
	function suggest(field: HTMLTextAreaElement, explicit = false) {
		setIndex(-1);
		if (!assist || (!explicit && field.selectionStart !== field.selectionEnd)) {
			setMenu(undefined);
			return;
		}
		const items = assist.completions(schema ?? {}, field.value, field.selectionStart, explicit);
		setMenu({ value: field.value, name, options: items });
	}
	function pick(item: Completion) {
		const next = value.slice(0, item.from) + item.insert + value.slice(item.to);
		// After inserting a placeholder for an enum or boolean, immediately
		// offer its values, including on touch keyboards without Ctrl+Space.
		const choices =
			item.detail && assist && schema
				? assist.completions(schema, next, item.from + item.start, true)
				: [];
		setMenu(choices.length ? { value: next, name, options: choices } : undefined);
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
			{help && help.fields.length > 0 && (
				<details className={styles.fields}>
					<summary>
						{help.nested ? "params" : ru ? "Поля" : "Fields"} ({help.fields.length}){" "}
						<span>Ctrl + Space</span>
					</summary>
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
				</details>
			)}
		</div>
	);
}
