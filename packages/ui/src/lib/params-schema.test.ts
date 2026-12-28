import { catalogue, stubs } from "@vkma.dev/bridge-schema/catalogue";
import { expect, test } from "vitest";
import { requestCode } from "./format.ts";
import {
	appendField,
	completions,
	methodSchema,
	schemaHelp,
	type Completion,
} from "./params-schema.ts";

function suggest(method: string, marked: string) {
	const cursor = marked.indexOf("|");
	const text = marked.replace("|", "");
	const options = completions(methodSchema(`VKWebApp${method}`)!, text, cursor);
	return {
		labels: options.map(item => item.label),
		apply(label: string) {
			const item = options.find(option => option.label === label)!;
			return replace(text, item);
		},
	};
}

function replace(text: string, item: Completion) {
	return text.slice(0, item.from) + item.insert + text.slice(item.to);
}

test("all built-in methods can be opened, including unconstrained payloads and object unions", () => {
	for (const name of Object.keys(catalogue.props)) {
		const schema = methodSchema(name)!;
		const help = schemaHelp(schema, JSON.stringify(stubs[name] ?? {}), false);
		for (const field of help.fields) {
			const inserted = replace("{}", appendField("{}", field));
			expect(Object.keys(JSON.parse(inserted))).toEqual([field.key]);
		}
	}
	expect(methodSchema("Unknown")).toBeUndefined();
	expect(methodSchema("constructor")).toBeUndefined();
});

test("completion respects sibling keys and preserves text outside an unfinished property", () => {
	const cursor = suggest("ShowImages", '{"images":["🙂"], "st|}');
	expect(cursor.labels).toEqual(["start_index"]);
	expect(cursor.apply("start_index")).toBe('{"images":["🙂"], "start_index": 0}');
	expect(suggest("ShowImages", '{"im|": ["my image"]}').apply("images")).toBe(
		'{"images": ["my image"]}',
	);
	expect(suggest("ShowImages", '{"images":[], |}').labels).toEqual(["start_index"]);
	expect(suggest("CallAPIMethod", '{"params":{"v":"5.199", |}}').labels).toEqual([
		"access_token",
	]);
});

test("resolves enum and const choices inside references, unions and arrays", () => {
	expect(suggest("ShowStoryBox", '{"background_type":"v|"}').apply('"video"')).toBe(
		'{"background_type":"video"}',
	);
	expect(suggest("ShowStoryBox", '{"stickers":[{"sticker_type": |}]}').labels).toEqual([
		'"renderable"',
		'"native"',
	]);
});

test("checks required fields, arrays and typed additional properties without rejecting extensions", () => {
	const check = (method: string, text: string) =>
		schemaHelp(methodSchema(`VKWebApp${method}`)!, text, false).warning;
	expect(check("StorageGet", '{"custom":1}')).toContain("$.keys: required");
	expect(check("StorageGet", '{"keys":["a",3]}')).toContain("$.keys[1]: expected string");
	expect(check("StorageGet", '{"keys":[],"experimental":true}')).toBeUndefined();
	expect(
		check("CallAPIMethod", '{"method":"a","params":{"access_token":"","v":"5","count":1}}'),
	).toBeUndefined();
	expect(
		check("CallAPIMethod", '{"method":"a","params":{"access_token":"","v":"5","count":[]}}'),
	).toContain("$.params.count");
	expect(check("ShowStoryBox", '{"background_type":"bad"}')).toContain('"image"');
});

test("copy as code quotes arbitrary method names and uses the clipboard masking policy", () => {
	const source = requestCode('custom"method', {
		message: "тест",
		params: { access_token: "do-not-export" },
	});
	expect(source).toContain('await bridge.send("custom\\"method", ');
	expect(source).toContain('"message": "тест"');
	expect(source).not.toContain("do-not-export");
});
