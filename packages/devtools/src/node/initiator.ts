import { SourceMap, type SourceMapPayload } from "node:module";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import type { CallFrame } from "@vkma.dev/protocol";
import type { ViteDevServer } from "vite";

/** Never resolve, transform or fetch a collector-provided URL. Only look up
 * modules already served to the browser. HMR replaces the transform map,
 * so a cache keyed by map identity needs no separate invalidation path. */
export function viteInitiator(server: ViteDevServer) {
	const maps = new WeakMap<object, SourceMap>();
	const { root, base } = server.config;
	const modules = server.environments.client.moduleGraph.urlToModuleMap;
	return (frame: CallFrame): CallFrame => {
		try {
			const path = decodeURI(frame.file);
			const mod = modules.get(path.startsWith(base) ? `/${path.slice(base.length)}` : path);
			const map = mod?.transformResult?.map;
			if (!mod?.file || !map?.mappings || mod.file.includes("/node_modules/")) {
				return frame;
			}
			let sourceMap = maps.get(map);
			if (!sourceMap) {
				sourceMap = new SourceMap(map as SourceMapPayload);
				maps.set(map, sourceMap);
			}
			const entry = sourceMap.findEntry(frame.line - 1, frame.column - 1);
			// findEntry may return the previous line for an unmapped range.
			if (
				!("originalSource" in entry) ||
				entry.generatedLine !== frame.line - 1 ||
				!entry.originalSource ||
				resolve(dirname(mod.file), entry.originalSource) !== mod.file
			) {
				return frame;
			}
			const file = relative(root, mod.file).replaceAll("\\", "/");
			const editorFile = relative(process.cwd(), mod.file).replaceAll("\\", "/");
			if (isAbsolute(file) || file.startsWith("../") || /[?#:]/.test(file)) {
				return frame;
			}
			return {
				...frame,
				file,
				line: entry.originalLine + 1,
				column: entry.originalColumn + 1,
				// Vite's existing editor middleware resolves from process.cwd().
				...(!isAbsolute(editorFile) && !editorFile.startsWith("../")
					? { editor: { file: editorFile, base } }
					: {}),
			};
		} catch {
			// Invalid escapes or a broken plugin map must not drop the send.
			return frame;
		}
	};
}
