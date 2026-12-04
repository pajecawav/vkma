/**
 * Zip the static directory with fflate.
 *
 * Improvements over upstream (`zip-a-folder@0.0.12`):
 * - explicit empty-dir entries and deterministic (sorted) entry order
 * - filenames with spaces are just filenames (upstream issue #119)
 * - no `./build.zip` litter: the archive stays in memory unless a prebuilt
 *   `bundle` is configured
 */

import { constants } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { unzipSync, Zip, ZipDeflate, ZipPassThrough } from "fflate";
import { throwIfAborted } from "./api/retry.ts";
import { DeployError } from "./errors.ts";

export interface ZipOptions {
	readonly signal?: AbortSignal;
	/** Called for every file added to the archive. */
	readonly onEntry?: (relativePath: string, bytes: number) => void;
}

type WalkEntry = { name: string; file?: string };

const MAX_ZIP_SIZE = 0xff_ff_ff_fe;
const MAX_ZIP_ENTRIES = 0xff_fe;

async function* walk(
	dir: string,
	current: string,
	signal?: AbortSignal,
): AsyncGenerator<WalkEntry> {
	throwIfAborted(signal);
	const entries = (await fs.readdir(current, { withFileTypes: true })).toSorted((a, b) =>
		a.name.localeCompare(b.name, "en"),
	);
	for (const entry of entries) {
		throwIfAborted(signal);
		const absolute = path.join(current, entry.name);
		const relative = path.relative(dir, absolute).split(path.sep).join("/");
		if (entry.isDirectory()) {
			yield { name: `${relative}/` };
			yield* walk(dir, absolute, signal);
			continue;
		}
		if (entry.isFile()) {
			yield { name: relative, file: absolute };
			continue;
		}
		if (entry.isSymbolicLink()) {
			const target = await fs.realpath(absolute).catch(() => undefined);
			if (target === undefined || !(await fs.stat(target)).isFile()) {
				continue;
			}
			const fromRoot = path.relative(dir, target);
			if (
				fromRoot === ".." ||
				fromRoot.startsWith(`..${path.sep}`) ||
				path.isAbsolute(fromRoot)
			) {
				throw new DeployError(
					"config",
					`Symlinked file "${relative}" points outside staticPath`,
					{
						code: "E_EXTERNAL_SYMLINK",
					},
				);
			}
			yield { name: relative, file: target };
		}
	}
}

export interface ZipResult {
	readonly archive: Uint8Array;
	readonly files: number;
	readonly bytes: number;
}

/** Zips `dir` into an in-memory archive. Fails on an empty directory. */
export async function zipDirectory(dir: string, options: ZipOptions = {}): Promise<ZipResult> {
	const { signal } = options;
	throwIfAborted(signal);
	// DOS timestamps encode local calendar fields, not UTC instants.
	const mtime = new Date(1980, 0, 1);
	const chunks: Uint8Array[] = [];
	let archiveBytes = 0;
	let entries = 0;
	let files = 0;
	let bytes = 0;
	const tooLarge = () =>
		new DeployError("config", "Build exceeds classic ZIP limits", { code: "E_ZIP_TOO_LARGE" });
	const zip = new Zip((error, chunk) => {
		if (error) {
			throw new DeployError("config", `Failed to create ZIP: ${error.message}`, {
				cause: error,
			});
		}
		archiveBytes += chunk.length;
		if (archiveBytes > MAX_ZIP_SIZE) {
			throw tooLarge();
		}
		chunks.push(chunk);
	});

	try {
		const root = await fs.realpath(dir);
		for await (const entry of walk(root, root, signal)) {
			throwIfAborted(signal);
			entries += 1;
			if (entries > MAX_ZIP_ENTRIES) {
				throw tooLarge();
			}
			const member =
				entry.file === undefined
					? new ZipPassThrough(entry.name)
					: new ZipDeflate(entry.name, { level: 6 });
			member.mtime = mtime;
			zip.add(member);
			if (entry.file !== undefined) {
				let fileBytes = 0;
				// Process one file at a time; the returned archive stays in
				// memory, but source bytes never accumulate across files.
				const file = await fs.open(
					entry.file,
					constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
				);
				try {
					if (!(await file.stat()).isFile()) {
						throw new DeployError(
							"config",
							`Build entry "${entry.name}" is no longer a file`,
							{
								code: "E_BAD_BUILD_ENTRY",
							},
						);
					}
					for await (const chunk of file.createReadStream({ autoClose: false, signal })) {
						throwIfAborted(signal);
						fileBytes += chunk.length;
						if (fileBytes > MAX_ZIP_SIZE) {
							throw tooLarge();
						}
						member.push(chunk);
					}
				} finally {
					await file.close();
				}
				files += 1;
				bytes += fileBytes;
				options.onEntry?.(entry.name, fileBytes);
			}
			member.push(new Uint8Array(0), true);
		}
		if (files === 0) {
			throw new DeployError("config", `staticPath "${dir}" is empty — nothing to deploy`, {
				code: "E_EMPTY_BUNDLE",
			});
		}
		throwIfAborted(signal);
		zip.end();
	} catch (cause) {
		zip.terminate();
		throwIfAborted(signal);
		if (cause instanceof DeployError) {
			throw cause;
		}
		throw new DeployError(
			"config",
			`Cannot read staticPath ${dir}: ${(cause as Error).message}`,
			{ cause },
		);
	}
	const archive = new Uint8Array(archiveBytes);
	let offset = 0;
	for (const chunk of chunks) {
		archive.set(chunk, offset);
		offset += chunk.length;
	}
	return { archive, files, bytes };
}

/** Read the directory without inflating the contents. */
export function archiveFiles(archive: Uint8Array): ReadonlySet<string> {
	const files = new Set<string>();
	try {
		unzipSync(archive, {
			filter: ({ name }) => {
				if (!name.endsWith("/")) {
					files.add(name);
				}
				return false;
			},
		});
	} catch {
		throw new DeployError("config", "Bundle is not a readable ZIP archive", {
			code: "E_BAD_ZIP",
		});
	}
	return files;
}
