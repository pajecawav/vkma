import type { OkRequest } from "./generated/typescript/requests.ts";

export type { OkRequest };
export type MethodMap = {
	[Request in OkRequest as Request["method"]]: { params: Request["params"] };
};
export type MethodName = keyof MethodMap;
export type MethodParams<Name extends MethodName> = MethodMap[Name]["params"];
