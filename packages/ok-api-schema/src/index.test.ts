import { Ajv2020 } from "ajv/dist/2020.js";
import { expect, expectTypeOf, test } from "vitest";
import requests from "../schema/requests.json";
import { extractRequest } from "../scripts/extract.ts";
import { methodParameters } from "./catalogue.ts";
import type { MethodParams, OkRequest } from "./index.ts";

test("the published schema couples method names to required, serialized parameters", () => {
	const ajv = new Ajv2020();
	for (const key of ["x-ok-type", "x-ok-csv", "x-ok-values", "x-ok-session", "x-ok-allowlist"]) {
		ajv.addKeyword(key);
	}
	const validate = ajv.compile(requests);
	const request: OkRequest = {
		method: "users.getInfo",
		params: { uids: "12,34", fields: "first_name,last_name" },
	};
	expectTypeOf<MethodParams<"users.getInfo">>().toEqualTypeOf<{
		uids: string;
		fields: string;
		emptyPictures?: boolean;
	}>();
	expect(validate(request)).toBe(true);
	expect(validate({ ...request, params: { uids: "12" } })).toBe(false);
	expect(validate({ ...request, params: { ...request.params, uids: [12, 34] } })).toBe(false);
	expect(validate({ method: "friends.get", params: { sort_type: "PRESENT" } })).toBe(true);
	expect(validate({ method: "friends.get", params: { sort_type: "BAD" } })).toBe(false);
	expect(validate({ method: "payment.getDailyTransactionsFromServer", params: {} })).toBe(true);
	expect(validate({ method: "callbacks.payment", params: {} })).toBe(false);
});

test("the client catalogue excludes prohibited, restricted and deprecated calls", () => {
	expect(methodParameters["payment.getDailyTransactionsFromServer"]).toBeUndefined();
	expect(methodParameters["users.setStatus"]).toBeUndefined();
	expect(methodParameters["apps.getByVkId"]).toBeUndefined();
	expect(methodParameters["vk.notifications.sendMessage"]?.required).toContain("user_ids");
	expect(methodParameters["market.pin"]?.required).toContain("on");
	const fields = (name: string) => methodParameters[name]?.properties["fields"]?.suggestions;
	expect(fields("users.getCurrentUser")).toContain("first_name");
	expect(fields("users.getCurrentUser")).not.toContain("bio");
	expect(fields("users.getInfo")).toContain("bio");
});

test("refresh checks the calculator against the request table, including on zero-row pages", () => {
	const page = `<h3>friends.get</h3><table><thead><tr><th>Название</th><th>Обязательный</th></tr></thead>
	<tbody><tr><td>uid</td><td>Да</td><td><span class="type" data-json="&quot;String&quot;">String[]</span></td></tr></tbody></table>
	<script>var calc_params = "method=friends.get&method_protection=SESSION_OPTIONAL&uid="</script>`;
	const params = extractRequest("friends.get", page).properties.params;
	expect(params.required).toEqual(["uid"]);
	expect(params.properties["uid"]).toMatchObject({ type: "string", "x-ok-csv": true });
	expect(() => extractRequest("friends.get", page.replace("Обязательный", "changed"))).toThrow(
		/count/,
	);
	expect(() => extractRequest("friends.get", page.replace("&uid=", "&fid="))).toThrow(/row/);
	expect(() => extractRequest("friends.get", "<h3>friends.get</h3>")).toThrow(/Unexpected/);
});
