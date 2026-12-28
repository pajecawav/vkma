/**
 * Generates `src/generated` from the VK API schema submodule:
 *
 * 1. Transform the per-section `methods` / `objects` / `responses` JSON files
 *    (VK dialect → plain JSON Schema `definitions`) into `.schema-transformed/`.
 * 2. Run json2code: `typescript` target as-is, `zod` + `valibot` targets with
 *    an `exportSuffix: "Schema"`; `rootExports: "auto"` everywhere, since the
 *    VK doc roots are pure metadata (json2code would otherwise export `unknown`
 *    placeholders named after the file).
 * 3. Emit `version.ts` (API_VERSION), `enum-names.ts` (…EnumNames constants)
 *    and per-target `index.ts` barrels with explicit named re-exports.
 *
 * Run via `pnpm generate` from the package root.
 */

import type { Dirent } from "node:fs";
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { generate } from "@pajecawav/json2code";
import type { ApiParameter } from "../src/catalogue.ts";
import {
	buildBarrel,
	EXPORT_SUFFIX,
	renderEnumNamesModule,
	renderMethodMapModule,
	renderVersionModule,
	type MethodMapEntry,
} from "./lib/emit.ts";
import { pascal } from "./lib/naming.ts";
import {
	attributeResponseDef,
	collectEnumNames,
	transformMethodsDoc,
	transformResponsesDoc,
	type EnumNamesEntry,
	type VkSchemaDocument,
} from "./lib/transform.ts";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const schemaDir = path.join(pkgRoot, "schema");
const tmpDir = path.join(pkgRoot, ".schema-transformed");
const outDir = path.join(pkgRoot, "src", "generated");

const STEMS = ["methods", "objects", "responses"] as const;
type Stem = (typeof STEMS)[number];
/** json2code options shared by every target; see the header comment. */
const GENERATE_OPTIONS = {
	rootExports: "auto",
	/** valibot: structural type alias + `v.GenericSchema` annotation — keeps
	 * generated `.d.ts` tiny instead of materializing `SchemaWithPipe<…>`. */
	genericAnnotations: true,
} as const;

async function main(): Promise<void> {
	let apiVersion: string | undefined;
	const enumEntries = new Map<string, EnumNamesEntry>();
	let transformedFiles = 0;
	const methodEntries = new Map<string, MethodMapEntry>();
	const parameters = new Map<string, Record<string, RawParameter>>();
	const enums = new Map<string, unknown[]>();
	const responsesByMethod = new Map<string, string[]>();
	const methodNamesBySection = new Map<string, ReadonlySet<string>>();
	let orphanResponseDefs = 0;

	// Fail fast on an uninitialized/missing submodule, before any output dir is wiped.
	const sections = await listSections();
	if (sections.length === 0) {
		throw new Error(
			`api-schema: no schema sections found in ${relPath(schemaDir)} — run \`git submodule update --init --recursive\` first`,
		);
	}

	await rm(tmpDir, { recursive: true, force: true });
	await rm(outDir, { recursive: true, force: true });
	await mkdir(tmpDir, { recursive: true });

	for (const section of sections) {
		for (const stem of STEMS) {
			const raw = await readJson<VkSchemaDocument>(section, stem);
			if (raw === undefined) {
				continue;
			}
			let doc: VkSchemaDocument;
			if (stem === "methods") {
				const result = transformMethodsDoc(raw);
				doc = result.doc;
				apiVersion ??= result.version;
				const undNames = new Set<string>();
				for (const dotted of result.methods) {
					const und = dotted.replaceAll(".", "_");
					const defs = doc.definitions as Record<
						string,
						{ properties: Record<string, RawParameter> }
					>;
					parameters.set(dotted, defs[`${und}_params`]!.properties);
					undNames.add(und);
					methodEntries.set(und, {
						dotted,
						section,
						paramsDef: `${und}_params`,
						responses: [],
					});
				}
				methodNamesBySection.set(section, undNames);
			} else if (stem === "responses") {
				doc = transformResponsesDoc(raw);
			} else {
				doc = raw;
			}
			const definitions = (doc.definitions ?? {}) as Record<string, unknown>;
			if (stem === "responses") {
				const undNames = methodNamesBySection.get(section) ?? new Set<string>();
				for (const defName of Object.keys(definitions)) {
					if (!defName.endsWith("_response")) {
						continue;
					}
					const attributed = attributeResponseDef(
						defName.slice(0, -"_response".length),
						undNames,
					);
					if (attributed === null) {
						orphanResponseDefs++;
						continue;
					}
					const responses = responsesByMethod.get(attributed) ?? [];
					responses.push(defName);
					responsesByMethod.set(attributed, responses);
				}
			}
			for (const [defName, def] of Object.entries(definitions)) {
				if (
					stem === "objects" &&
					def &&
					typeof def === "object" &&
					"enum" in def &&
					Array.isArray(def.enum)
				) {
					enums.set(defName, def.enum);
				}
				const entry = collectEnumNames(defName, def);
				if (entry) {
					enumEntries.set(defName, entry);
				}
			}
			const file = path.join(tmpDir, section, `${stem}.json`);
			await mkdir(path.dirname(file), { recursive: true });
			await writeFile(file, `${JSON.stringify(doc, null, "\t")}\n`);
			transformedFiles++;
		}
	}

	if (!apiVersion) {
		throw new Error("api-schema: no `version` field found in any methods.json");
	}

	await generate({
		input: tmpDir,
		output: outDir,
		targets: ["typescript"],
		options: GENERATE_OPTIONS,
	});
	await generate({
		input: tmpDir,
		output: outDir,
		targets: ["zod", "valibot"],
		options: { ...GENERATE_OPTIONS, exportSuffix: EXPORT_SUFFIX },
	});

	const entries = [...enumEntries.values()].toSorted((a, b) =>
		a.defName.localeCompare(b.defName),
	);
	// Only parameter metadata, never the response graph or runtime validators.
	function metadata({
		type,
		description,
		required,
		items,
		$ref,
		enum: values,
	}: RawParameter): unknown {
		const ref = $ref?.split("/").at(-1);
		return {
			type,
			description,
			required,
			enum: values ?? (ref && enums.get(ref)),
			items: items && metadata(items),
		};
	}
	const methods = Object.fromEntries(
		[...parameters].map(([name, fields]) => [
			name,
			Object.fromEntries(
				Object.entries(fields).map(([key, field]) => [key, metadata(field)]),
			),
		]),
	);
	await writeFile(
		path.join(outDir, "catalogue.ts"),
		`import type { ApiParameter } from "../catalogue.ts";\nexport const methodParameters: Record<string, Record<string, ApiParameter>> = ${JSON.stringify(methods)};\n`,
	);
	await writeFile(path.join(outDir, "typescript", "version.ts"), renderVersionModule(apiVersion));
	await writeFile(
		path.join(outDir, "typescript", "enum-names.ts"),
		renderEnumNamesModule(entries),
	);
	const methodMapEntries: MethodMapEntry[] = [...methodEntries.entries()]
		.map(([und, entry]) => ({
			dotted: entry.dotted,
			section: entry.section,
			paramsDef: entry.paramsDef,
			responses: (responsesByMethod.get(und) ?? []).toSorted((a, b) => a.localeCompare(b)),
		}))
		.toSorted((a, b) => a.dotted.localeCompare(b.dotted));
	await writeFile(
		path.join(outDir, "typescript", "method-map.ts"),
		renderMethodMapModule(methodMapEntries, "typescript"),
	);
	await writeFile(
		path.join(outDir, "zod", "method-map.ts"),
		renderMethodMapModule(methodMapEntries, "zod"),
	);
	await writeFile(
		path.join(outDir, "valibot", "method-map.ts"),
		renderMethodMapModule(methodMapEntries, "valibot"),
	);
	const enumNamesExports = entries.map(entry => `${pascal(entry.defName)}EnumNames`);
	await writeFile(
		path.join(outDir, "typescript", "index.ts"),
		await buildBarrel(
			path.join(outDir, "typescript"),
			"",
			{ version: true, enumNames: enumNamesExports, methodMap: true },
			true,
		),
	);
	await writeFile(
		path.join(outDir, "zod", "index.ts"),
		await buildBarrel(
			path.join(outDir, "zod"),
			"Schema",
			{ version: false, enumNames: [], methodMap: true },
			false,
		),
	);
	await writeFile(
		path.join(outDir, "valibot", "index.ts"),
		await buildBarrel(
			path.join(outDir, "valibot"),
			"Schema",
			{ version: false, enumNames: [], methodMap: true },
			false,
		),
	);

	const withResponse = methodMapEntries.filter(entry => entry.responses.length > 0).length;
	const summary = [
		`sections: ${sections.length}`,
		`transformed docs: ${transformedFiles}`,
		`methods: ${methodMapEntries.length}, with response: ${withResponse}, orphan response defs: ${orphanResponseDefs}`,
		`EnumNames constants: ${entries.length}`,
		`API_VERSION: ${apiVersion}`,
	];
	console.log(`api-schema: ${summary.join(", ")}`);
}

/** List the section directories inside the schema submodule. */
async function listSections(): Promise<string[]> {
	let entries: Dirent[];
	try {
		entries = await readdir(schemaDir, { withFileTypes: true });
	} catch (error) {
		if (isEnoent(error)) {
			throw new Error(
				`api-schema: schema dir ${relPath(schemaDir)} not found — run \`git submodule update --init --recursive\` first`,
				{ cause: error },
			);
		}
		throw error;
	}
	return entries
		.filter(entry => entry.isDirectory())
		.map(entry => entry.name)
		.toSorted((a, b) => a.localeCompare(b));
}

/**
 * Read a per-section schema document. `undefined` only means "this section
 * has no such file"; anything else (unreadable file, broken JSON) fails the
 * build instead of silently dropping the section.
 */
async function readJson<T>(section: string, stem: Stem): Promise<T | undefined> {
	const file = path.join(schemaDir, section, `${stem}.json`);
	let content: string;
	try {
		content = await readFile(file, "utf8");
	} catch (error) {
		if (isEnoent(error)) {
			return undefined;
		}
		throw new Error(`api-schema: cannot read ${relPath(file)}`, { cause: error });
	}
	try {
		return JSON.parse(content) as T;
	} catch (error) {
		throw new Error(`api-schema: invalid JSON in ${relPath(file)}`, { cause: error });
	}
}

function isEnoent(error: unknown): boolean {
	return (
		typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT"
	);
}

/** Render a path relative to the package root, for error messages. */
function relPath(target: string): string {
	return path.relative(pkgRoot, target);
}

interface RawParameter extends ApiParameter {
	$ref?: string;
	items?: RawParameter;
}

await main();
