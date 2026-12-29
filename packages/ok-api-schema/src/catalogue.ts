/** Method-specific fields for calls using a user session. */
export interface MethodParameters {
	required: string[];
	properties: Record<
		string,
		{
			type: "string" | "boolean" | "integer" | "number";
			enum?: string[];
			csv?: boolean;
			suggestions?: string[];
		}
	>;
}

export { methodParameters } from "./generated/catalogue.ts";
