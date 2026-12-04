import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { TunnelError } from "../errors.ts";

const lockHost = createHash("sha256").update(os.hostname()).digest("hex").slice(0, 16);
const errorCode = (error: unknown): string => (error as NodeJS.ErrnoException).code ?? "";

async function removeEmptyLock(dir: string): Promise<void> {
	try {
		await fs.rmdir(dir);
	} catch (error) {
		if (!["ENOENT", "ENOTEMPTY", "EEXIST"].includes(errorCode(error))) {
			throw error;
		}
	}
}

async function release(dir: string, owner: string): Promise<void> {
	await fs.unlink(path.join(dir, owner)).catch(error => {
		if (errorCode(error) !== "ENOENT") {
			throw error;
		}
	});
	await removeEmptyLock(dir);
}

async function clearAbandonedLock(dir: string): Promise<void> {
	const owners = await fs.readdir(dir).catch(error => {
		if (errorCode(error) === "ENOENT") {
			return [];
		}
		throw error;
	});
	if (owners.length === 0) {
		await removeEmptyLock(dir);
		return;
	}
	const owner = owners[0];
	if (owners.length !== 1 || owner === undefined) {
		return;
	}
	const [host, rawPid] = owner.split("-");
	const pid = Number(rawPid);
	if (host !== lockHost || !Number.isSafeInteger(pid) || pid <= 0) {
		return;
	}
	try {
		process.kill(pid, 0);
	} catch (error) {
		if (errorCode(error) === "ESRCH") {
			// Remove only the previous owner's marker. rmdir cannot remove
			// a successor: its directory is already nonempty on publication.
			await release(dir, owner);
		}
	}
}

export async function withProfileLock<T>(file: string, action: () => Promise<T>): Promise<T> {
	const dir = `${file}.lock`;
	await fs.mkdir(path.dirname(dir), { recursive: true });
	const claim = await fs.mkdtemp(`${dir}.claim-`);
	const owner = `${lockHost}-${String(process.pid)}-${randomBytes(6).toString("hex")}`;
	let acquired = false;
	try {
		await fs.writeFile(path.join(claim, owner), "");
		for (let attempt = 0; attempt <= 20; attempt++) {
			try {
				// Publish a nonempty directory atomically. Rename cannot
				// replace another owner's nonempty directory.
				await fs.rename(claim, dir);
				acquired = true;
				break;
			} catch (error) {
				if (!["EEXIST", "ENOTEMPTY", "EPERM"].includes(errorCode(error))) {
					throw error;
				}
				await clearAbandonedLock(dir);
				if (attempt < 20) {
					await sleep(75);
				}
			}
		}
		if (!acquired) {
			throw new TunnelError(
				"user",
				"Another operation is using this tunnel profile; try again shortly",
				{ code: "E_PROFILE_BUSY" },
			);
		}
		return await action();
	} finally {
		if (acquired) {
			await release(dir, owner);
		} else {
			await fs.rm(claim, { recursive: true, force: true });
		}
	}
}
