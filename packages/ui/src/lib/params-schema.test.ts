import { API_VERSION } from "@vkma.dev/api-schema";
import { methodParameters } from "@vkma.dev/api-schema/catalogue";
import { catalogue, stubs } from "@vkma.dev/bridge-schema/catalogue";
import { methodParameters as okParameters } from "@vkma.dev/ok-api-schema/catalogue";
import { expect, test } from "vitest";
import { requestCode } from "./format.ts";
import {
	appendField,
	apiContext,
	apiSchema as buildApiSchema,
	completions,
	methodSchema,
	schemaHelp,
	type Completion,
} from "./params-schema.ts";
import { apiMethod, okMethod, apiDocs, localTokenSlot } from "./sandbox-call.ts";
import { scopeChoices } from "./scopes.ts";

function apiSchema(text: string, name = apiMethod) {
	return buildApiSchema(apiContext(name, text)!, methodParameters, okParameters);
}

test("VK API hints follow the inner method and preserve the Bridge envelope", () => {
	const options = (marked: string) => {
		const text = marked.replace("|", "");
		return completions(apiSchema(text), text, marked.indexOf("|"));
	};
	expect(options('{"method":"groups.getBy|"}').map(item => item.label)).toContain(
		'"groups.getById"',
	);
	expect(options('{"method":"users.get","params":{"use|"}}')[0]?.label).toBe("user_ids");
	expect(
		options('{"method":"users.get","params":{"fields":"city,pho|"}}').find(
			item => item.label === '"photo_100"',
		)?.insert,
	).toBe('"city,photo_100"');
	const text = '{"params":{"v":"5.199","access_token":""},"method":"users.get"}';
	const help = schemaHelp(apiSchema(text), text, false);
	expect(help.warning).toBeUndefined();
	const field = help.fields.find(item => item.key === "name_case")!;
	expect(JSON.parse(replace(text, appendField(text, field, help.nested))).params.name_case).toBe(
		"Nom",
	);
	const invalid = text.replace('"v"', '"name_case":"bad","v"');
	expect(schemaHelp(apiSchema(invalid), invalid, false).warning).toContain("$.params.name_case");
});

test("local requests use the right envelope even before their catalogue loads", () => {
	const text = '{"use_local":true,"method":"users.getInfo","params":{"access_token":""}}';
	const schema = buildApiSchema(apiContext(apiMethod, text)!, methodParameters);
	expect(schemaHelp(schema, text, false).warning).toBeUndefined();
	expect(completions(schema, text, text.indexOf("users.") + 6, true)).toEqual([]);
	expect(suggest("GetAuthToken", '{"app|"}').labels).toContain("append_local");
	expect(suggest("GetUserInfo", '{"use_|"}').labels).toContain("use_local");
});

test("both OK routes complete methods, required parameters, CSV fields and local credentials", () => {
	for (const name of [apiMethod, okMethod]) {
		const draft = (params: object, method = "users.getInfo") =>
			JSON.stringify({
				...(name === apiMethod && { use_local: true }),
				method,
				params,
			});
		const options = (marked: string) => {
			const text = marked.replace("|", "");
			return completions(apiSchema(text, name), text, marked.indexOf("|"));
		};
		const labels = (marked: string) => options(marked).map(c => c.label);
		const users = labels(draft({}, "users.get|"));
		expect(users).toContain('"users.getInfo"');
		expect(users).not.toContain('"users.get"');
		expect(labels(draft({ "ui|": "" }))).toEqual(["uids"]);
		expect(labels(draft({ access_token: "{{|" }))).toEqual([JSON.stringify(localTokenSlot)]);
		expect(options(draft({ fields: "uid,first_n|" }))[0]?.insert).toBe('"uid,first_name"');
		expect(labels(draft({ sort_type: "PR|" }, "friends.get"))).toEqual(['"PRESENT"']);
		const params = {
			access_token: localTokenSlot,
			...(name === okMethod && { application_key: "public" }),
		};
		const help = (text: string) => schemaHelp(apiSchema(text, name), text, false);
		const empty = help(draft(params));
		expect(empty.warning).toContain("$.params.uids");
		expect(empty.fields.map(item => item.key)).not.toContain("v");
		expect(
			help(draft({ ...params, uids: "1,2", fields: "uid,first_name", emptyPictures: true }))
				.warning,
		).toBeUndefined();
		expect(help(draft(params, "experimental.new")).warning).toBeUndefined();
		expect(help(draft({ access_token: "" }, "users.getCurrentUser")).warning).toBe(
			name === okMethod ? "$.params.application_key: required" : undefined,
		);
	}
});

test("routing follows only the top-level flag, and OK links preserve dotted groups", () => {
	expect(apiContext(apiMethod, '{"params":{"use_local":true}}')?.local).toBe(false);
	expect(apiContext(apiMethod, '{"use_local":true,"method":"users.ge')?.local).toBe(true);
	expect(
		apiDocs({ name: okMethod, params: { method: "vk.notifications.sendMessage" } })?.href,
	).toBe("https://apiok.ru/dev/methods/rest/vk.notifications/vk.notifications.sendMessage");
});

test("a new v uses the schema version without constraining an explicit version", () => {
	const text = '{"method":"users.get","params":{"access_token":""}}';
	const schema = apiSchema(text);
	const field = schemaHelp(schema, text, false).fields.find(item => item.key === "v")!;
	const next = replace(text, appendField(text, field, true));
	expect(JSON.parse(next).params.v).toBe(API_VERSION);
	expect(schemaHelp(schema, next.replace(API_VERSION, "5.131"), false).warning).toBeUndefined();
});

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

test("scope completion keeps permissions either side of the caret and excludes duplicates", () => {
	const options = suggest("GetAuthToken", '{"scope":"friends,ph|,wall"}');
	expect(options.apply('"photos"')).toBe('{"scope":"friends,photos,wall"}');
	expect(suggest("GetAuthToken", '{"scope":"friends,|,wall"}').labels).not.toContain('"wall"');
	expect(scopeChoices("friends,ph")).toEqual(["friends,photos"]);
	expect(scopeChoices("friends,")).not.toContain("friends,friends");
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
