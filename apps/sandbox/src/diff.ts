import { isObject } from "./call";

type Change = { path: string; before: unknown; after: unknown };

// Compare JSON by key (arrays by index), independent of object insertion order.
export function diffResponses(before: unknown, after: unknown) {
	const changes: Change[] = [];
	const limit = 200;
	function visit(a: unknown, b: unknown, path: string, depth: number) {
		if (a === b || changes.length > limit) {
			return;
		}
		if (depth < 32 && Array.isArray(a) && Array.isArray(b)) {
			for (let i = 0; i < Math.max(a.length, b.length) && changes.length <= limit; i++) {
				visit(a[i], b[i], `${path}[${i}]`, depth + 1);
			}
		} else if (depth < 32 && isObject(a) && isObject(b)) {
			for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
				const segment = /^[\w$]+$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;
				visit(
					Object.hasOwn(a, key) ? a[key] : undefined,
					Object.hasOwn(b, key) ? b[key] : undefined,
					path + segment,
					depth + 1,
				);
			}
		} else {
			changes.push({ path, before: a, after: b });
		}
	}
	visit(before, after, "$", 0);
	return { changes: changes.slice(0, limit), truncated: changes.length > limit };
}
