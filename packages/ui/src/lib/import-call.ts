import { parse, type AnyNode } from "acorn";
import { isObject, replayRequest } from "./sandbox-call.ts";

// Interpret only the JSON-shaped subset of the syntax tree. No evaluation,
// bindings, computed keys, accessors or object spreads.
function literal(node: AnyNode, depth = 0): unknown {
	if (depth > 32) {
		throw new Error("Too deeply nested");
	}
	switch (node.type) {
		case "Literal":
			if (
				node.value === null ||
				typeof node.value === "string" ||
				typeof node.value === "boolean" ||
				Number.isFinite(node.value)
			) {
				return node.value;
			}
			break;
		case "UnaryExpression":
			if (
				node.operator === "-" &&
				node.argument.type === "Literal" &&
				typeof node.argument.value === "number" &&
				Number.isFinite(node.argument.value)
			) {
				return -node.argument.value;
			}
			break;
		case "ArrayExpression":
			return node.elements.map(item => {
				if (!item) {
					throw new Error("Sparse array");
				}
				return literal(item, depth + 1);
			});
		case "ObjectExpression":
			return Object.fromEntries(
				node.properties.map(prop => {
					if (prop.type !== "Property" || prop.computed || prop.kind !== "init") {
						throw new Error("Expected a literal property");
					}
					const key =
						prop.key.type === "Identifier"
							? prop.key.name
							: literal(prop.key, depth + 1);
					if (typeof key !== "string" && typeof key !== "number") {
						throw new Error("Expected a property name");
					}
					return [key, literal(prop.value, depth + 1)];
				}),
			);
	}
	throw new Error("Expected a literal");
}

export function importCall(source: string) {
	const { body } = parse(source, { ecmaVersion: "latest", sourceType: "module" });
	const statement = body[0];
	if (body.length !== 1 || statement?.type !== "ExpressionStatement") {
		throw new Error("Expected a single call");
	}
	const expression = statement.expression;
	const call = expression.type === "AwaitExpression" ? expression.argument : expression;
	if (
		call.type !== "CallExpression" ||
		call.callee.type !== "MemberExpression" ||
		call.callee.object.type !== "Identifier" ||
		call.callee.object.name !== "bridge" ||
		call.callee.computed ||
		call.callee.property.type !== "Identifier" ||
		call.callee.property.name !== "send" ||
		!call.arguments[0] ||
		call.arguments.length > 2
	) {
		throw new Error("Expected bridge.send");
	}
	const name = literal(call.arguments[0]);
	const params = call.arguments[1] ? literal(call.arguments[1]) : {};
	if (typeof name !== "string" || !isObject(params)) {
		throw new Error("Invalid request");
	}
	return replayRequest(name, params);
}
