import { API_VERSION } from "@vkma.dev/api-schema";
import type { ApiParameter, methodParameters } from "@vkma.dev/api-schema/catalogue";
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";
import type { MethodParameters as OkParameters } from "@vkma.dev/ok-api-schema/catalogue";
import { findNodeAtLocation, getLocation, parseTree, type JSONPath } from "jsonc-parser";
import { launchKeys, isIdVariable } from "./launch-variables.ts";
import { apiMethod, authMethod, localTokenSlot, okMethod, tokenSlot } from "./sandbox-call.ts";
import { authScopes } from "./scopes.ts";

// Only the subset used by the hand-maintained Bridge request catalogue.
// Unknown methods and extra properties are intentionally allowed.
interface Schema {
	$ref?: string;
	type?: string;
	description?: string;
	enum?: unknown[];
	const?: unknown;
	anyOf?: Schema[];
	properties?: Record<string, Schema | true>;
	required?: string[];
	additionalProperties?: true | Schema;
	items?: Schema;
	suggestions?: string[];
	csv?: boolean;
	default?: string;
}

// The Bridge envelope accepts strings and numbers, even for VK API lists
// (comma-separated strings) and flags (0/1).
function apiField(param: ApiParameter): Schema {
	const description = param.description;
	if (Array.isArray(param.type)) {
		return { anyOf: param.type.map(type => apiField({ ...param, type })) };
	}
	if (param.type === "array") {
		return {
			type: "string",
			csv: true,
			suggestions: param.items?.enum?.map(String),
			description,
		};
	}
	if (param.type === "boolean") {
		return { type: "number", enum: [0, 1], description };
	}
	return { type: param.type, enum: param.enum, description };
}

function vkParams(fields: Record<string, ApiParameter> = {}) {
	const entries = Object.entries(fields);
	return {
		required: entries.filter(([, field]) => field.required).map(([key]) => key),
		properties: {
			v: { type: "string", default: API_VERSION, suggestions: [API_VERSION] },
			...Object.fromEntries(entries.map(([key, field]) => [key, apiField(field)])),
		},
	};
}

export function apiContext(event: string, text: string) {
	const name = event.trim();
	if (name !== apiMethod && name !== okMethod) {
		return undefined;
	}
	const tree = text.length <= 100_000 && parseTree(text);
	const local =
		name === okMethod || (!!tree && findNodeAtLocation(tree, ["use_local"])?.value === true);
	const method: unknown = tree && findNodeAtLocation(tree, ["method"])?.value;
	return { name, local, method: typeof method === "string" ? method : "" };
}

export function apiSchema(
	{ name, local, method }: NonNullable<ReturnType<typeof apiContext>>,
	vk?: typeof methodParameters,
	ok?: Record<string, OkParameters>,
) {
	const base = methodSchema(name, local)!;
	const methods = local ? ok : vk;
	if (!methods) {
		return base;
	}
	const params = child(base, "params") as Schema;
	const known = Object.hasOwn(methods, method);
	const spec = local
		? known
			? ok?.[method]
			: undefined
		: vkParams(known ? vk?.[method] : undefined);
	return {
		...base,
		properties: {
			...base.properties,
			method: { type: "string", suggestions: Object.keys(methods) },
			params: {
				...params,
				required: [...(params.required ?? []), ...(spec?.required ?? [])],
				properties: {
					...params.properties,
					...spec?.properties,
				},
			},
		},
	};
}

const defs = eventsSchema.$defs as Record<string, Schema>;
export function methodSchema(name: string, local = false): Schema | undefined {
	const key = catalogue.props[name.trim()];
	const schema = typeof key === "string" ? defs[key] : undefined;
	if (name.trim() === authMethod && schema) {
		return {
			...schema,
			properties: {
				...schema.properties,
				scope: { type: "string", csv: true, suggestions: authScopes },
			},
		};
	}
	const ok = name.trim() === okMethod;
	if ((name.trim() === apiMethod || ok) && schema) {
		const variant = ok
			? schema
			: branches(schema).find(node => (child(node, "use_local") as Schema)?.const === local)!;
		const params = branches(child(variant, "params"))[0]!;
		return {
			...variant,
			properties: {
				...variant.properties,
				...(!ok && { use_local: { type: "boolean" } }),
				params: {
					...params,
					properties: {
						...params.properties,
						access_token: {
							type: "string",
							suggestions: [ok || local ? localTokenSlot : tokenSlot],
						},
					},
				},
			},
		};
	}
	return schema;
}

function branches(schema?: Schema | true): Schema[] {
	if (!schema) {
		return [];
	}
	if (schema === true) {
		return [{}];
	}
	if (schema.$ref) {
		return branches(defs[schema.$ref.slice("#/$defs/".length)]);
	}
	return schema.anyOf?.flatMap(branches) ?? [schema];
}

function child(schema: Schema, key: string | number) {
	if (typeof key === "number") {
		return schema.items;
	}
	if (schema.properties && Object.hasOwn(schema.properties, key)) {
		return schema.properties[key];
	}
	return typeof schema.additionalProperties === "object"
		? schema.additionalProperties
		: undefined;
}

function alternatives(schema: Schema, path: JSONPath) {
	return path.reduce<Schema[]>(
		(nodes, key) => nodes.flatMap(node => branches(child(node, key))),
		branches(schema),
	);
}

function literals(node: Schema): unknown[] {
	return node.enum ?? ("const" in node ? [node.const] : []);
}

function describe(node: Schema): string {
	if (node.csv) {
		return "string (CSV)";
	}
	if (node.items) {
		return `Array<${branches(node.items).map(describe).join(" | ")}>`;
	}
	return (
		literals(node)
			.map(item => JSON.stringify(item))
			.join(" | ") ||
		node.type ||
		"unknown"
	);
}

function schemaFields(nodes: Schema[]) {
	const keys = new Set(nodes.flatMap(node => Object.keys(node.properties ?? {})));
	return [...keys].map(key => {
		const variants = nodes.flatMap(node => branches(node.properties?.[key]));
		return {
			key,
			type: [...new Set(variants.map(describe))].join(" | "),
			required: nodes.every(node => node.required?.includes(key)),
			description: variants.find(node => node.description)?.description,
			node: variants[0],
		};
	});
}

function sample(schema?: Schema | true, depth = 0): unknown {
	const node = branches(schema)[0];
	if (!node || depth > 6) {
		return null;
	}
	if (node.default !== undefined) {
		return node.default;
	}
	const values = literals(node);
	if (values.length) {
		return values[0];
	}
	switch (node.type) {
		case "object":
			return Object.fromEntries(
				(node.required ?? []).map(key => [key, sample(child(node, key), depth + 1)]),
			);
		case "array":
			return [];
		case "number":
		case "integer":
			return 0;
		case "boolean":
			return false;
		default:
			return "";
	}
}

export function schemaHelp(schema: Schema, text: string, ru: boolean) {
	const nodes = branches(schema);
	const fields = schemaFields(nodes);
	let value: unknown;
	try {
		value = JSON.parse(text.trim() || "{}");
	} catch {
		// Syntax and the top-level object contract are handled by the caller.
		return { fields };
	}
	function check(options: Schema[], data: unknown, path: string): string | undefined {
		if (isIdVariable(data, path.split(".").at(-1) ?? "")) {
			return undefined;
		}
		const failures = options.map(node => {
			const values = literals(node);
			const kind = data === null ? "null" : Array.isArray(data) ? "array" : typeof data;
			const wrongType =
				node.type === "integer" ? !Number.isInteger(data) : node.type && kind !== node.type;
			if ((values.length && !values.includes(data)) || wrongType) {
				return `${path}: ${ru ? "ожидается" : "expected"} ${describe(node)}`;
			}
			if (Array.isArray(data) && node.items) {
				for (const [i, item] of data.entries()) {
					const issue = check(branches(node.items), item, `${path}[${i}]`);
					if (issue) {
						return issue;
					}
				}
			} else if (data && typeof data === "object") {
				for (const key of node.required ?? []) {
					if (!Object.hasOwn(data, key)) {
						return `${path}.${key}: ${ru ? "обязательное поле" : "required"}`;
					}
				}
				for (const [key, item] of Object.entries(data)) {
					const issue = check(branches(child(node, key)), item, `${path}.${key}`);
					if (issue) {
						return issue;
					}
				}
			}
			return undefined;
		});
		if (!failures.length || failures.includes(undefined)) {
			return undefined;
		}
		const expected = [...new Set(options.map(describe))];
		return expected.length === 1
			? failures[0]
			: `${path}: ${ru ? "ожидается" : "expected"} ${expected.join(" | ")}`;
	}
	const warning =
		value && typeof value === "object" && !Array.isArray(value)
			? check(nodes, value, "$")
			: undefined;
	if (
		fields.some(field => field.key === "method" && field.node?.suggestions) &&
		value &&
		typeof value === "object" &&
		"params" in value &&
		value.params &&
		typeof value.params === "object" &&
		!Array.isArray(value.params)
	) {
		return {
			fields: schemaFields(alternatives(schema, ["params"])),
			warning,
			value: value.params,
			nested: true,
		};
	}
	return { fields, warning, value };
}

export interface Completion {
	label: string;
	detail?: string;
	from: number;
	to: number;
	insert: string;
	/** Select the placeholder, or put the caret inside an empty string/container. */
	start: number;
	end: number;
}

// Use the tolerant parser for cursor context only. Replace just the partial
// token, leaving whitespace, siblings and already-entered values untouched.
export function completions(
	schema: Schema,
	text: string,
	cursor: number,
	explicit = false,
): Completion[] {
	if (text.length > 100_000) {
		return [];
	}
	const { path, previousNode, isAtPropertyKey } = getLocation(text, cursor);
	const prefix = text.slice(0, cursor);
	const token =
		previousNode && previousNode.offset + previousNode.length >= cursor
			? previousNode
			: undefined;
	const from = token?.offset ?? cursor - (prefix.match(/[\w-]+$/)?.[0].length ?? 0);
	const typed = text.slice(from, cursor);
	let query = explicit && token ? "" : typed.replace(/^"/, "").replace(/"$/, "").toLowerCase();
	const end = token ? token.offset + token.length : cursor;
	const to = typed.startsWith('"') && text[end - 1] !== '"' ? cursor : end;
	const after = text.slice(to).trimStart();
	const before = text.slice(0, from).trimEnd();
	if (!isAtPropertyKey) {
		const slot = typed.startsWith('"') && typed.match(/\{\{(v\w*)?$/);
		if (slot && path.at(-1) !== "access_token") {
			const from = cursor - slot[0].length;
			const to = cursor + (text.slice(cursor).match(/^\w*\}\}/)?.[0].length ?? 0);
			return launchKeys
				.filter(key => key.startsWith(slot[1] ?? ""))
				.map(key => {
					const insert = `{{${key}}}`;
					return {
						label: insert,
						insert,
						from,
						to,
						start: insert.length,
						end: insert.length,
					};
				});
		}
		if (
			!path.length ||
			![":", ",", "["].includes(before.slice(-1)) ||
			(!explicit && typed.endsWith('"') && typed.length > 1)
		) {
			return [];
		}
		const nodes = alternatives(schema, path);
		const values = nodes.flatMap(
			node => node.suggestions ?? (node.type === "boolean" ? [true, false] : literals(node)),
		);
		const csv = nodes.some(node => node.csv);
		const prior =
			csv && typed.startsWith('"') ? typed.slice(1, typed.lastIndexOf(",") + 1) : "";
		const tail = csv ? text.slice(cursor, to - 1) : "";
		const rest = tail.includes(",") ? tail.slice(tail.indexOf(",")) : "";
		if (csv) {
			query = query.slice(prior.length).trimStart();
		}
		const used = new Set(
			(prior + rest)
				.split(",")
				.map(item => item.trim())
				.filter(Boolean),
		);
		return [...new Set(values)]
			.filter(
				value => String(value).toLowerCase().startsWith(query) && !used.has(String(value)),
			)
			.map(value => {
				const label = JSON.stringify(value);
				const insert = csv ? `"${prior}${label.slice(1, -1)}${rest}"` : label;
				return {
					label,
					insert,
					from,
					to,
					start: insert.length,
					end: insert.length,
				};
			});
	}
	if (!/[{,]$/.test(before)) {
		return [];
	}
	const parent = path.slice(0, -1);
	const tree = parseTree(text);
	const object = tree && findNodeAtLocation(tree, parent);
	const existing = new Set(
		object?.children
			?.filter(prop => prop.offset !== from)
			.map(prop => prop.children?.[0]?.value as string),
	);
	const fields = schemaFields(alternatives(schema, parent));
	return fields
		.filter(({ key }) => !existing.has(key) && key.toLowerCase().startsWith(query))
		.map(field => {
			const key = JSON.stringify(field.key);
			if (after.startsWith(":")) {
				return {
					label: field.key,
					detail: field.type,
					from,
					to,
					insert: key,
					start: key.length,
					end: key.length,
				};
			}
			return insertField(field, from, to, "", after.startsWith('"') ? ", " : "");
		});
}

type Field = ReturnType<typeof schemaFields>[number];

export function appendField(text: string, field: Field, nested = false): Completion {
	const tree = nested && parseTree(text);
	const params = tree && findNodeAtLocation(tree, ["params"]);
	const from = params ? params.offset + params.length - 1 : text.lastIndexOf("}");
	const before = text.slice(0, from).trimEnd();
	const multiline = text.includes("\n");
	const empty = before.endsWith("{");
	const indent = nested ? "\n  " : "\n";
	const prefix =
		from === -1 ? "{" : (empty ? "" : ",") + (multiline ? indent + "  " : empty ? "" : " ");
	return insertField(
		field,
		from === -1 ? 0 : before.length,
		from === -1 ? text.length : from,
		prefix,
		from === -1 ? "}" : multiline ? indent : "",
	);
}

function insertField(
	field: Field,
	from: number,
	to: number,
	prefix: string,
	suffix: string,
): Completion {
	const head = `${prefix}${JSON.stringify(field.key)}: `;
	const value = JSON.stringify(sample(field.node));
	const inside = ['""', "[]", "{}"].includes(value);
	return {
		label: field.key,
		detail: field.type,
		from,
		to,
		insert: head + value + suffix,
		start: head.length + (inside ? 1 : 0),
		end: head.length + (inside ? 1 : value.length),
	};
}
