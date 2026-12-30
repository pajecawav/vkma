/**
 * The collector bootstrap injected into the app page's HTML: a plain
 * (non-module) script that pins the panel base on a global and appends
 * the real module tag at runtime, after the app's own module scripts.
 *
 * It must survive being placed in `<head>` before `<body>` exists (the
 * rsbuild adapter's tag injection lands there), hence the DOM wait.
 */
export interface InjectSnippetConfig {
	/** Initial FAB placement; a placement picked in the panel wins over it. */
	fabPosition?: string;
	initiator?: boolean;
}

// Stringified into the classic bootstrap. The module collector may start after
// VKWebAppInit. Observe just the first handle assignment, restore an ordinary
// data property immediately and keep stacks only for still-live ring entries.
function watchEarlySends() {
	const key = "__vkmaDevtoolsBridge";
	const stacks = new WeakMap<object, string>();
	let unsubscribe: (() => void) | undefined;
	function attach(handle: {
		tap: { subscribe(listener: (event: { kind: string }) => void): () => void };
	}) {
		Object.defineProperty(globalThis, key, {
			value: handle,
			configurable: true,
			writable: true,
			enumerable: true,
		});
		try {
			unsubscribe = handle.tap.subscribe(event => {
				if (event.kind === "send") {
					try {
						const stack = new Error().stack;
						if (typeof stack === "string") {
							stacks.set(event, stack.slice(0, 32768));
						}
					} catch {
						/* a page stack formatter can throw */
					}
				}
			});
		} catch {
			/* older or foreign handle */
		}
	}
	if (!(key in globalThis)) {
		Object.defineProperty(globalThis, key, { configurable: true, set: attach });
		Object.assign(globalThis, {
			__VKMA_EARLY_STACKS__: () => {
				unsubscribe?.();
				if (Object.getOwnPropertyDescriptor(globalThis, key)?.set === attach) {
					Reflect.deleteProperty(globalThis, key);
				}
				Reflect.deleteProperty(globalThis, "__VKMA_EARLY_STACKS__");
				return stacks;
			},
		});
	}
}

export function injectSnippet(base: string, config: InjectSnippetConfig = {}): string {
	// Config globals are emitted only when set, so the default install
	// keeps the historical single-global snippet.
	const globals = [`globalThis.__VKMA_DEVTOOLS_BASE__=${JSON.stringify(base)}`];
	const configured = Object.entries(config).filter(
		([, value]) => value !== undefined && value !== false,
	);
	if (configured.length > 0) {
		globals.push(
			`globalThis.__VKMA_DEVTOOLS_CONFIG__=${JSON.stringify(Object.fromEntries(configured))}`,
		);
	}
	if (config.initiator) {
		globals.push(`(${watchEarlySends.toString()})()`);
	}
	return `${globals.join(";")};(function(){function m(){var s=document.createElement("script");s.type="module";s.src=${JSON.stringify(`${base}inject.js`)};document.body.appendChild(s);}if(document.body){m()}else{document.addEventListener("DOMContentLoaded",m);}})();`;
}
