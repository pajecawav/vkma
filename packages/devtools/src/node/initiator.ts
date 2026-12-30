import { SourceMap } from "node:module";
import { basename, dirname, isAbsolute, relative, resolve } from "node:path";
import { linkedModuleKey, type CallFrame } from "@vkma.dev/protocol";
import { normalizePath, searchForWorkspaceRoot, type ViteDevServer } from "vite";

function within(root: string, file: string) {
	const path = normalizePath(relative(root, file));
	return !isAbsolute(path) && path !== ".." && !path.startsWith("../");
}

/** Never resolve, transform or fetch a collector-provided URL. Only look up
 * modules already served to the browser. HMR replaces the transform map,
 * so a cache keyed by map identity needs no separate invalidation path. */
export function viteInitiator(server: ViteDevServer) {
	const maps = new WeakMap<object, SourceMap>();
	const { root, base } = server.config;
	const workspace = searchForWorkspaceRoot(root);
	const modules = server.environments.client.moduleGraph.urlToModuleMap;
	const linked = new Map<string, string | null>();
	let indexedSize = -1;
	function linkedModule(key: string) {
		// Lazy: most apps don't call Bridge from a linked package. Keep URLs,
		// not transforms, and leave ambiguous keys unresolved.
		if (indexedSize !== modules.size) {
			linked.clear();
			for (const url of modules.keys()) {
				if (url.startsWith("/@fs/") && !url.includes("?")) {
					const id = linkedModuleKey(url);
					linked.set(id, linked.has(id) ? null : url);
				}
			}
			indexedSize = modules.size;
		}
		const url = linked.get(key);
		return url ? modules.get(url) : undefined;
	}
	return (frame: CallFrame): CallFrame => {
		try {
			const path = decodeURI(frame.file);
			const external = path.startsWith("/@linked/");
			const mod = external
				? linkedModule(path)
				: modules.get(path.startsWith(base) ? `/${path.slice(base.length)}` : path);
			if (external) {
				frame = { ...frame, file: basename(path), ignored: true };
			}
			if (!mod?.file || !within(workspace, mod.file) || mod.file.includes("/node_modules/")) {
				return frame;
			}
			const linkedFile = !within(root, mod.file);
			if (linkedFile) {
				const file = normalizePath(relative(workspace, mod.file));
				const library = basename(
					file.match(/^(.+?)\/(?:dist|src|lib)\//)?.[1] ?? dirname(file),
				);
				frame = { ...frame, file, library, ignored: false };
			}
			const map = mod.transformResult?.map;
			if (!map?.mappings || !("sources" in map)) {
				return frame;
			}
			let sourceMap = maps.get(map);
			if (!sourceMap) {
				sourceMap = new SourceMap({
					...map,
					file: mod.file,
					sourceRoot: "",
					sourcesContent: [],
				});
				maps.set(map, sourceMap);
			}
			const entry = sourceMap.findEntry(frame.line - 1, frame.column - 1);
			// findEntry may return the previous line for an unmapped range.
			if (
				!("originalSource" in entry) ||
				entry.generatedLine !== frame.line - 1 ||
				!entry.originalSource
			) {
				return frame;
			}
			// A bundle may include ignored sources even when the bundle URL
			// itself looks like application code. Keep the hint on JS fallbacks.
			const index = map.sources.indexOf(entry.originalSource);
			const hints = map as { ignoreList?: number[]; x_google_ignoreList?: number[] };
			if (hints.ignoreList?.includes(index) || hints.x_google_ignoreList?.includes(index)) {
				frame = { ...frame, ignored: true };
			}
			const source = resolve(dirname(mod.file), entry.originalSource);
			if (normalizePath(source).includes("/node_modules/")) {
				return { ...frame, ignored: true };
			}
			const scope = linkedFile ? workspace : root;
			const file = normalizePath(relative(scope, source));
			if (!within(scope, source) || /[?#:]/.test(file)) {
				return frame;
			}
			const editorFile = normalizePath(relative(process.cwd(), source));
			return {
				...frame,
				file,
				line: entry.originalLine + 1,
				column: entry.originalColumn + 1,
				// Vite's existing editor middleware resolves from process.cwd().
				...(!isAbsolute(editorFile) &&
				(within(process.cwd(), source) || within(workspace, process.cwd()))
					? { editor: { file: editorFile, base } }
					: {}),
			};
		} catch {
			// Invalid escapes or a broken plugin map must not drop the send.
			return frame;
		}
	};
}
