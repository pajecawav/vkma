/**
 * Cheap filesystem checks before packaging or network requests.
 * Replaces upstream's silent failures (zipping `./undefined`,
 * `TypeError` on a missing `endpoints` key) with actionable errors.
 */

import fs from "node:fs/promises";
import path from "node:path";
import type { ResolvedConfig } from "./config/schema.ts";
import { DeployError } from "./errors.ts";

export interface PreflightResult {
	readonly staticPath?: string;
	readonly bundlePath?: string;
	readonly endpointFiles: readonly { platform: string; endpoint: string; file: string }[];
}

export function endpointFilePath(staticPath: string, endpoint: string): string {
	return path.join(staticPath, endpointArchivePath(endpoint));
}

/** Resolve the URL path to a ZIP entry without changing the value sent to VK. */
export function endpointArchivePath(endpoint: string): string {
	const pathname = endpoint.split(/[?#]/, 1)[0] ?? "";
	const invalidPath = () =>
		new DeployError(
			"config",
			`Invalid endpoint path ${JSON.stringify(pathname)}: expected a file within the build`,
			{
				code: "E_BAD_ENDPOINT_PATH",
			},
		);
	const scheme = /^[a-z][a-z0-9+.-]*:/i;
	const urlPath = pathname.replaceAll("\\", "/");
	if (urlPath.startsWith("//") || scheme.test(urlPath)) {
		throw invalidPath();
	}

	let segments: string[];
	try {
		segments = urlPath
			.replace(/^\//, "")
			.split("/")
			.map(segment => decodeURIComponent(segment));
	} catch {
		throw new DeployError(
			"config",
			`Invalid percent escape in endpoint path ${JSON.stringify(pathname)}`,
			{
				code: "E_BAD_ENDPOINT_PATH",
			},
		);
	}
	const leaf = segments.at(-1);
	// Decode separately so an encoded slash cannot become a path separator.
	if (
		!leaf ||
		leaf === "." ||
		leaf === ".." ||
		segments.some(
			segment => segment.includes("/") || segment.includes("\\") || segment.includes("\0"),
		)
	) {
		throw invalidPath();
	}

	const entry = path.posix.normalize(segments.join("/"));
	if (entry.startsWith("../") || scheme.test(entry)) {
		throw invalidPath();
	}
	return entry;
}

export function resolveBuildPaths(
	config: ResolvedConfig,
	cwd: string,
): Pick<PreflightResult, "staticPath" | "bundlePath"> {
	return {
		staticPath:
			config.staticPath === undefined ? undefined : path.resolve(cwd, config.staticPath),
		bundlePath: config.bundle === undefined ? undefined : path.resolve(cwd, config.bundle),
	};
}

export async function preflight(config: ResolvedConfig, cwd: string): Promise<PreflightResult> {
	const endpointFiles: { platform: string; endpoint: string; file: string }[] = [];
	const { bundlePath, staticPath: staticAbs } = resolveBuildPaths(config, cwd);

	if (bundlePath !== undefined) {
		const stats = await fs.stat(bundlePath).catch(() => undefined);
		if (stats === undefined) {
			throw new DeployError(
				"config",
				`Bundle file not found: ${config.bundle} (resolved: ${bundlePath})`,
				{
					code: "E_NO_BUNDLE",
				},
			);
		}
		if (!stats.isFile()) {
			throw new DeployError("config", `Bundle path is not a file: ${bundlePath}`, {
				code: "E_NO_BUNDLE",
			});
		}
		return { bundlePath, endpointFiles };
	}

	if (staticAbs === undefined) {
		throw new DeployError("config", "Set staticPath or bundle before deploying", {
			code: "E_NO_STATIC_PATH",
		});
	}
	const staticStats = await fs.stat(staticAbs).catch(() => undefined);
	if (staticStats === undefined) {
		throw new DeployError(
			"config",
			`staticPath "${config.staticPath}" does not exist (resolved: ${staticAbs}). Fix staticPath or build the app first — upstream silently zipped "./undefined" here.`,
			{ code: "E_NO_STATIC_PATH" },
		);
	}
	if (!staticStats.isDirectory()) {
		throw new DeployError("config", `staticPath is not a directory: ${staticAbs}`, {
			code: "E_NO_STATIC_PATH",
		});
	}

	// Upstream parity: only platforms explicitly configured in `endpoints`
	// are checked (and later sent as endpoint_* params). Unconfigured
	// platforms are left to VK server defaults. A config with just
	// `endpoints: { web: "custom.html" }` deploys without index.html.
	for (const [platform, endpoint] of Object.entries(config.endpoints)) {
		const file = endpointFilePath(staticAbs, endpoint);
		const stats = await fs.stat(file).catch(() => undefined);
		if (stats === undefined || !stats.isFile()) {
			throw new DeployError(
				"config",
				`Endpoint file for "${platform}" not found: ${file} (endpoint: "${endpoint}"). Upstream reported this as: File ${file} not found.`,
				{ code: "E_NO_ENDPOINT" },
			);
		}
		endpointFiles.push({ platform, endpoint, file });
	}

	return { staticPath: staticAbs, endpointFiles };
}
