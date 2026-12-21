/**
 * Internal to the Vite plugin — NOT part of the `/vite` entry. The exit
 * guard and the bounded close the plugin's shutdown path is built on live
 * here so tests can drive the guard with an injected `exit` without any
 * of it turning into public API.
 */

import os from "node:os";

/**
 * The plugin's own cap on the graceful tunnel close while Vite is shutting
 * down — a floor. A handle may declare a longer `closeTimeoutMs` (the
 * bound of its provider's teardown), and `stop()` waits that long instead.
 */
export const EXIT_CLOSE_CAP_MS = 1500;

/** Signals that end a Vite process without running a single plugin hook. */
const EXIT_SIGNALS: readonly NodeJS.Signals[] = ["SIGINT", "SIGHUP"];

export interface ExitGuardOptions {
	readonly signals?: readonly NodeJS.Signals[];
	/** The Vite CLI delegates these signals to the plugin despite its passive exit listeners. */
	readonly viteCli?: boolean;
	/** Replaces `process.exit` (tests). */
	readonly exit?: (code: number) => void;
}

/**
 * Owns the exit signals Vite never handles, for as long as a tunnel is
 * live: close the bridge first, then leave the way the signal would
 * have (128 + signal number). Listeners are additive in Node — nothing
 * is overridden — but the default "die on SIGINT" only applies while no
 * listener exists, which is why the handler must exit by itself. A
 * repeated signal exits at once, except for the Vite CLI's SIGINT echo.
 *
 * For an embedded Vite, leave existing listeners in charge. The Vite CLI
 * can have a passive signal-exit listener that simply re-sends the signal;
 * that listener does not close Vite and must not prevent this guard.
 *
 * Returns the disposer.
 */
export function installExitGuard(
	close: () => Promise<void>,
	options: ExitGuardOptions = {},
): () => void {
	const exit = options.exit ?? ((code: number): void => void process.exit(code));
	const installed: Array<{ signal: NodeJS.Signals; handler: () => void }> = [];
	for (const signal of options.signals ?? EXIT_SIGNALS) {
		if (!options.viteCli && process.listenerCount(signal) > 0) {
			continue;
		}
		let exiting = false;
		const code = 128 + os.constants.signals[signal];
		const handler = (): void => {
			if (exiting) {
				// Vite 8.4 releases its command lock and re-sends SIGINT to
				// itself. Let the bounded close finish before leaving.
				if (!options.viteCli || signal !== "SIGINT") {
					exit(code);
				}
				return;
			}
			exiting = true;
			// No logging: on SIGHUP the terminal is already gone.
			void close()
				.catch(() => undefined)
				.then(() => exit(code));
		};
		process.on(signal, handler);
		installed.push({ signal, handler });
	}
	return () => {
		for (const { signal, handler } of installed) {
			process.off(signal, handler);
		}
	};
}

/** Resolves with `promise`, or when `ms` passes — whichever comes first. */
export function cap(promise: Promise<unknown>, ms: number): Promise<void> {
	return new Promise(resolve => {
		const timer = setTimeout(resolve, ms);
		timer.unref?.();
		void promise
			.catch(() => undefined)
			.then(() => {
				clearTimeout(timer);
				resolve(undefined);
			});
	});
}
