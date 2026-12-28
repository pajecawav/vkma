/** Request metadata for editors. Array items may reference a named enum. */
export interface ApiParameter {
	type?: string | string[];
	description?: string;
	required?: boolean;
	enum?: (string | number)[];
	items?: ApiParameter;
}

export { methodParameters } from "./generated/catalogue.ts";
