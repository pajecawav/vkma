import { stubs } from "@vkma.dev/bridge-schema/catalogue";
import { catalogue, eventsSchema } from "@vkma.dev/bridge-schema/schema";

/** Keep local $refs resolvable without returning the whole catalogue per method. */
export function bridgeContract(method: string | undefined) {
	if (
		!method ||
		(!Object.hasOwn(catalogue.props, method) && !Object.hasOwn(catalogue.receive, method))
	) {
		throw new Error("Unknown Bridge entry. See vkma://bridge for available names.");
	}
	const defs: Record<string, unknown> = Object.create(null);
	function collect(value: unknown): void {
		if (!value || typeof value !== "object") {
			return;
		}
		for (const [key, child] of Object.entries(value)) {
			if (key === "$ref" && typeof child === "string" && child.startsWith("#/$defs/")) {
				reference(child.slice("#/$defs/".length));
			} else {
				collect(child);
			}
		}
	}
	function reference(name: string | undefined) {
		if (!name) {
			return undefined;
		}
		if (!Object.hasOwn(defs, name)) {
			defs[name] = eventsSchema.$defs[name];
			collect(defs[name]);
		}
		return { $ref: `#/$defs/${name}` };
	}

	return {
		method,
		kind: catalogue.props[method] ? "method" : "event",
		params: stubs[method],
		events: catalogue.events[method],
		request: reference(catalogue.props[method]),
		receive: reference(catalogue.receive[method]),
		$defs: defs,
	};
}
