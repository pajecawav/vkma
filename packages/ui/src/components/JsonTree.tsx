import { createContext, memo, useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { copyText } from "../lib/clipboard.ts";
import { propertyPath, propertyText, type TreePath } from "../lib/tree-copy.ts";
import styles from "./JsonTree.module.css";

/**
 * Chrome-DevTools-style collapsible JSON tree (ported from the inspector's
 * PayloadCollapsedPreview, adapted to the vkma themes): colored
 * keys/strings/numbers, collapsed containers preview their first entries
 * inline (`{ key : {…}, count : 11 }`), arrays get a length row, children
 * render in 500-item chunks. Nodes are memoized. Collapsed subtrees cost
 * one cheap branch render on panel updates.
 */

const CHUNK_SIZE = 500;
const PREVIEW_ENTRIES = 5;
const PREVIEW_STRING_LENGTH = 30;

const EMPTY_ENTRIES: [string | number, unknown][] = [];

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

const isContainer = (value: unknown): value is Record<string, unknown> | unknown[] =>
	typeof value === "object" && value !== null;

const truncate = (value: string) =>
	value.length > PREVIEW_STRING_LENGTH ? `${value.slice(0, PREVIEW_STRING_LENGTH)}…` : value;

const childEntries = (value: unknown): [string | number, unknown][] => {
	if (Array.isArray(value)) {
		return value.map((item, index) => [index, item]);
	}
	if (isPlainObject(value)) {
		return Object.entries(value);
	}
	return EMPTY_ENTRIES;
};

const formatPrimitive = (value: unknown): string => {
	if (value === null) {
		return "null";
	}
	if (value === undefined) {
		return "undefined";
	}
	if (typeof value === "string") {
		return `"${value}"`;
	}
	if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
		return value.toString();
	}
	return JSON.stringify(value);
};

const Mini = memo(function Mini({ value }: { value: unknown }) {
	if (Array.isArray(value)) {
		return <span className={styles.muted}>Array({value.length})</span>;
	}
	if (isPlainObject(value)) {
		return <span className={styles.muted}>{"{…}"}</span>;
	}
	if (typeof value === "string") {
		return <span className={styles.string}>"{truncate(value)}"</span>;
	}
	if (value === null || value === undefined) {
		return <span className={styles.nullValue}>{value === null ? "null" : "undefined"}</span>;
	}
	return <span className={styles.number}>{formatPrimitive(value)}</span>;
});

const CollapsedPreview = memo(function CollapsedPreview({ value }: { value: unknown }) {
	const isArray = Array.isArray(value);
	const entries = isArray
		? (value as unknown[])
				.slice(0, PREVIEW_ENTRIES)
				.map((item, index) => [index, item] as const)
		: Object.entries(value as Record<string, unknown>).slice(0, PREVIEW_ENTRIES);
	const total = isArray ? value.length : Object.keys(value as object).length;
	const hasMore = total > entries.length;

	return (
		<span>
			{isArray ? (
				<>
					<span className={styles.muted}>({total}) </span>
					<span className={styles.brace}>[</span>
				</>
			) : (
				<span className={styles.brace}>{"{"}</span>
			)}
			{entries.map(([key, child], index) => (
				<span key={key}>
					{index > 0 && ", "}
					{isArray ? (
						<span className={styles.muted}>{key}</span>
					) : (
						<span className={styles.key}>{key}</span>
					)}
					<span className={styles.colon}>:</span>
					<Mini value={child} />
				</span>
			))}
			{hasMore && <span className={styles.muted}>, …</span>}
			{isArray ? (
				<span className={styles.brace}>]</span>
			) : (
				<span className={styles.brace}>{"}"}</span>
			)}
		</span>
	);
});

const PrimitiveValue = memo(function PrimitiveValue({ value }: { value: unknown }) {
	return (
		<span
			className={[
				typeof value === "string" && styles.string,
				(typeof value === "number" || typeof value === "bigint") && styles.number,
				typeof value === "boolean" && styles.boolean,
				(value === null || value === undefined) && styles.nullValue,
			]
				.filter(Boolean)
				.join(" ")}
		>
			{formatPrimitive(value)}
		</span>
	);
});

const Chevron = memo(function Chevron({ open }: { open: boolean }) {
	return (
		<span className={styles.arrow}>
			<svg
				viewBox="0 0 24 24"
				width="12"
				height="12"
				fill="none"
				stroke="currentColor"
				strokeWidth="2"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
				className={`${styles.arrowIcon} ${open ? styles.arrowOpen : ""}`}
			>
				<path d="M9 5l7 7-7 7" />
			</svg>
		</span>
	);
});

interface TreeOptions {
	value: unknown;
	copyValues?: Readonly<Record<string, string>>;
	ru?: boolean;
	write?: (text: string) => Promise<boolean>;
}

const TreeContext = createContext<TreeOptions>({ value: undefined });
const rootPath: TreePath = [];

function PropertyActions({ path }: { path: TreePath }) {
	const { value, copyValues, ru, write = copyText } = useContext(TreeContext);
	const [copied, setCopied] = useState<boolean>();
	async function copy(text: string) {
		setCopied(await write(text));
	}
	return (
		<div className={styles.actions}>
			<button type="button" onClick={() => void copy(propertyText(value, path, copyValues))}>
				{ru ? "Копировать значение" : "Copy value"}
			</button>
			<button type="button" onClick={() => void copy(propertyPath(path))}>
				{ru ? "Копировать путь" : "Copy path"}
			</button>
			<span role="status">
				{copied === undefined
					? null
					: copied
						? ru
							? "Скопировано"
							: "Copied"
						: ru
							? "Ошибка копирования"
							: "Copy failed"}
			</span>
		</div>
	);
}

function ShowMore({ count }: { count: number }) {
	const { ru } = useContext(TreeContext);
	return (
		<>
			{ru ? "Показать ещё" : "show more"} {count}
		</>
	);
}

interface JsonNodeProps {
	name?: string | number;
	value: unknown;
	root?: boolean;
	parent: TreePath;
}

const JsonNode = memo(function JsonNode({ name, value, root, parent }: JsonNodeProps) {
	const path = useMemo(() => (name === undefined ? parent : [...parent, name]), [parent, name]);
	const [actions, setActions] = useState(false);
	const [expanded, setExpanded] = useState(root ?? false);
	const [shownCount, setShownCount] = useState(CHUNK_SIZE);

	const container = isContainer(value);
	const entries = useMemo(
		() => (container ? childEntries(value) : EMPTY_ENTRIES),
		[container, value],
	);
	const visibleItems = entries.slice(0, shownCount);
	const remaining = entries.length - shownCount;

	return (
		<div
			className={styles.node}
			onBlur={event => {
				if (!event.currentTarget.contains(event.relatedTarget)) {
					setActions(false);
				}
			}}
			onKeyDown={event => {
				if (actions && event.key === "Escape") {
					event.preventDefault();
					event.currentTarget.querySelector("button")?.focus();
					setActions(false);
				}
			}}
		>
			<div
				className={`${styles.row} ${container ? styles.rowBranch : ""}`}
				onClick={() => {
					if (container) {
						setExpanded(state => !state);
					}
				}}
			>
				{container ? <Chevron open={expanded} /> : <span className={styles.arrow} />}
				{name !== undefined && (
					<>
						<button
							type="button"
							className={styles.key}
							aria-expanded={actions}
							onClick={event => {
								event.stopPropagation();
								event.currentTarget.focus();
								setActions(!actions);
							}}
						>
							{name === "" ? '""' : name}
						</button>
						<span className={styles.colon}>:</span>
					</>
				)}
				{container ? (
					expanded ? (
						<span className={styles.muted}>{Array.isArray(value) ? "[…]" : "{…}"}</span>
					) : (
						<CollapsedPreview value={value} />
					)
				) : (
					<PrimitiveValue value={value} />
				)}
			</div>
			{actions && <PropertyActions path={path} />}
			{container && expanded && (
				<div className={styles.children}>
					{visibleItems.map(([key, child]) => (
						<JsonNode key={key} name={key} value={child} parent={path} />
					))}
					{remaining > 0 && (
						<button
							type="button"
							className={styles.more}
							onClick={() => {
								setShownCount(count => count + CHUNK_SIZE);
							}}
						>
							<ShowMore count={Math.min(CHUNK_SIZE, remaining)} />
						</button>
					)}
					{Array.isArray(value) && (
						<div className={styles.row}>
							<span className={styles.arrow} />
							<span className={styles.muted}>length</span>
							<span className={styles.colon}>:</span>
							<span className={styles.number}>{value.length}</span>
						</div>
					)}
				</div>
			)}
		</div>
	);
});

export function JsonTree({
	value,
	copyValues,
	wrap = false,
	ru,
	write,
}: TreeOptions & { wrap?: boolean }): ReactNode {
	const options = useMemo(
		() => ({ value, copyValues, ru, write }),
		[value, copyValues, ru, write],
	);
	return (
		<div className={wrap ? `${styles.tree} ${styles.wrap}` : styles.tree}>
			<TreeContext.Provider value={options}>
				<JsonNode value={value} root parent={rootPath} />
			</TreeContext.Provider>
		</div>
	);
}
