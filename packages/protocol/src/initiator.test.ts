import { expect, test } from "vitest";
import { parseInitiator, readFrames } from "./initiator.ts";

test("V8: skip the tap and Promise frames, keep application callers without launch data", () => {
	const trace = `Error
    at subscribe (https://app.test/__vkma/inject.js:1:10)
    at Object.emit (https://app.test/@fs/home/user/tap.js:18:38)
    at https://app.test/bridge.js:341:22
    at new Promise (<anonymous>)
    at Object.send (https://app.test/bridge.js:321:10)
    at async share (https://app.test/src/share.ts?t=77:10:16)
    at https://app.test/?sign=secret#k=secret:23:41
    at onClick (https://other.test/third-party.js:1:1)`;
	expect(parseInitiator(trace, "https://app.test")).toEqual([
		{ name: "share", file: "/src/share.ts", line: 10, column: 16 },
		{ file: "/", line: 23, column: 41 },
	]);
	expect(parseInitiator(trace.replace("src/share.ts", "__vkma/inject.js"))).toBeUndefined();
});

test("WebKit/Gecko: a bundled send and caller may share one URL", () => {
	const trace = `emit@https://app.test/app.js:1:2
@https://app.test/app.js:1:3
Promise@[native code]
send@https://app.test/app.js:1:4
init@https://app.test/app.js:1:5`;
	expect(parseInitiator(trace)).toEqual([{ name: "init", file: "/app.js", line: 1, column: 5 }]);
	expect(parseInitiator("Error\n at <anonymous>:1:2")).toBeUndefined();
});

test("raw capture skips inspector internals and never accepts a foreign editor target", () => {
	const trace = `at wrapper (https://inspect.test/inspector.js?id=private&k=secret:1:3)
at fn (https://cdn.test/app.js?access_token=secret:5:13)`;
	const frame = { file: "/app.js", line: 5, column: 13, name: "fn" };
	expect(parseInitiator(trace, undefined, false)).toEqual([frame]);
	expect(
		readFrames([
			{ ...frame, editor: { file: "../../outside", base: "//other.test/" } },
			{ ...frame, file: "/?sign=secret" },
			{ ...frame, file: "/@fs/home/user/app.ts" },
			{ ...frame, column: -2 },
		]),
	).toEqual([frame]);
});

test("linked files stay private behind a custom Vite base and in the remote inspector", () => {
	const trace = "at fn (https://app.test/base/@fs/home/user/private/hook.js?t=1:2:3)";
	expect(parseInitiator(trace, undefined, false)).toBeUndefined();
	const frames = parseInitiator(trace, "https://app.test", false);
	expect(frames?.[0]?.file).toMatch(/^\/@linked\/\w+\/hook\.js$/);
	expect(
		readFrames([{ file: "/base/@fs/home/user/app.ts", line: 2, column: 3 }]),
	).toBeUndefined();
});
