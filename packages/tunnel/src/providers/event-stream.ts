/**
 * The merged event stream every provider hands to the core: one
 * AsyncIterable fed by `push`, mirrored to the caller's `onEvent`, ending
 * once `end()` was called and the queue is drained.
 *
 * The iterable retains a bounded tail even with a slow reader: every
 * visitor connection adds events. `onEvent` still sees every event.
 */

import type { TunnelEvent } from "../core/types.ts";

/**
 * Maximum number of unread events kept for the iterator.
 * The oldest are dropped first.
 */
export const EVENT_TAIL = 256;

export interface EventStream {
	/** Queues one event, mirrors it to `onEvent` and wakes the iterator. */
	push(event: TunnelEvent): void;
	/** The tunnel is over: the iterable ends once the queued events are drained. */
	end(): void;
	readonly iterable: AsyncIterable<TunnelEvent>;
}

export function createEventStream(
	onEvent: ((event: TunnelEvent) => void) | undefined,
): EventStream {
	const queue: (TunnelEvent | undefined)[] = [];
	let read = 0;
	let pendingCount = 0;
	let notify: (() => void) | undefined;
	let finished = false;
	let cancelled = false;
	const wake = (): void => {
		const pending = notify;
		notify = undefined;
		pending?.();
	};

	async function* merged(): AsyncGenerator<TunnelEvent> {
		for (;;) {
			while (pendingCount > 0) {
				const event = queue[read] as TunnelEvent;
				queue[read] = undefined;
				read = (read + 1) % EVENT_TAIL;
				pendingCount -= 1;
				yield event;
			}
			if (finished || cancelled) {
				return;
			}
			await new Promise<void>(resolve => {
				notify = resolve;
			});
		}
	}

	const iterator = merged();
	const iterable: AsyncIterableIterator<TunnelEvent> = {
		[Symbol.asyncIterator]() {
			return this;
		},
		next: () => iterator.next(),
		return: () => {
			cancelled = true;
			queue.length = 0;
			pendingCount = 0;
			wake();
			return iterator.return(undefined);
		},
	};

	return {
		push(event) {
			if (finished) {
				return;
			}
			if (!cancelled) {
				queue[(read + pendingCount) % EVENT_TAIL] = event;
				if (pendingCount === EVENT_TAIL) {
					read = (read + 1) % EVENT_TAIL;
				} else {
					pendingCount += 1;
				}
				wake();
			}
			onEvent?.(event);
		},
		end() {
			finished = true;
			wake();
		},
		iterable,
	};
}
