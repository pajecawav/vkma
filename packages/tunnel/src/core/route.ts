import { DEFAULT_ROUTE } from "../constants.ts";

/** The DNS name that serves a route, relative to the tunnel's apex hostname. */
export function routeHostname(route: string, hostname: string): string {
	return route === DEFAULT_ROUTE || route === "" ? hostname : `${route}.${hostname}`;
}
