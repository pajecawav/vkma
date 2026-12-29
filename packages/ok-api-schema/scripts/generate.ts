import { readFileSync, writeFileSync } from "node:fs";
import { generate } from "@pajecawav/json2code";
import type { extractRequest } from "./extract.ts";

const input = "schema/requests.json";
const output = "src/generated";
const { diagnostics } = await generate({
	input,
	output,
	targets: ["typescript"],
	options: { naming: "origin", rootExports: false },
	clean: true,
});
if (diagnostics.length) {
	throw new Error(diagnostics.map(item => item.message).join("\n"));
}

// Keep the full schema and server-only methods out of the browser chunk.
const doc = JSON.parse(readFileSync(input, "utf8")) as {
	$defs: { OkRequest: { anyOf: ReturnType<typeof extractRequest>[] } };
};
const entries = doc.$defs.OkRequest.anyOf
	.filter(
		request =>
			request["x-ok-session"] !== "PROHIBITED" &&
			!request.deprecated &&
			!request["x-ok-allowlist"],
	)
	.map(({ properties: { method, params } }) => [
		method.const,
		{
			required: params.required,
			properties: Object.fromEntries(
				Object.entries(params.properties).map(([key, field]) => [
					key,
					{
						type: field.type,
						enum: field.enum,
						csv: field["x-ok-csv"],
						suggestions: field["x-ok-values"],
					},
				]),
			),
		},
	]);
writeFileSync(
	`${output}/catalogue.ts`,
	`import type { MethodParameters } from "../catalogue.ts";
export const methodParameters: Record<string, MethodParameters> = ${JSON.stringify(Object.fromEntries(entries))};
`,
);
