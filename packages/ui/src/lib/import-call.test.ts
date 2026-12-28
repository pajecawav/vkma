import { expect, test } from "vitest";
import { requestCode } from "./format.ts";
import { importCall } from "./import-call.ts";

test("pastes static JS calls and round-trips Copy as code", () => {
	const params = { items: ["a", null, -5, false], nested: { label: "тест" } };
	expect(
		importCall(
			"await bridge.send('Custom', {items:['a',null,-5,false], nested:{label:'тест'},});",
		),
	).toEqual({ name: "Custom", params });
	expect(importCall(requestCode("Custom", params))).toEqual({ name: "Custom", params });
	expect(importCall("bridge.send('VKWebAppGetUserInfo')").params).toEqual({});
});

test("refuses expressions and additional statements rather than executing or dropping them", () => {
	for (const input of [
		"{x:alert()}",
		"{...params}",
		"{get x(){}}",
		"{[key]:1}",
		"null",
		"[]",
		"{x:1n}",
	]) {
		expect(() => importCall(`bridge.send("Custom", ${input})`)).toThrow();
	}
	expect(() => importCall("bridge.send('Custom'); run()")).toThrow();
});
