import { eventBytes, TIMELINE_BYTES, TIMELINE_LIMIT } from "../shared/timeline-budget.ts";

/** The disconnected collector keeps no more history than the node ring. */
export class Backlog<T extends { name: string; payload?: unknown }> {
	private rows: { event: T; size: number }[] = [];
	private bytes = 0;

	public push(event: T): void {
		const size = eventBytes(event);
		if (size > TIMELINE_BYTES) {
			return;
		}
		this.rows.push({ event, size });
		this.bytes += size;
		while (this.rows.length > TIMELINE_LIMIT || this.bytes > TIMELINE_BYTES) {
			const oldest = this.rows.shift();
			if (oldest !== undefined) {
				this.bytes -= oldest.size;
			}
		}
	}

	public drain(): T[] {
		const rows = this.rows;
		this.rows = [];
		this.bytes = 0;
		return rows.map(row => row.event);
	}
}
