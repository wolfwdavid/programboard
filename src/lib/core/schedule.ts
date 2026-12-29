import { order } from './plan.ts';
import type { Task } from './schemas.ts';

export type Slot = {
	earliestStart: number;
	earliestFinish: number;
	slack: number;
	critical: boolean;
};

// Forward and backward pass over the likely estimates, in whole working days from day 0.
export function schedule(tasks: readonly Task[]): { duration: number; slots: Record<string, Slot> } {
	const { sorted, cyclic } = order(tasks);
	if (cyclic.length) throw new Error('A plan with a dependency cycle has no schedule.');

	const slots: Record<string, Slot> = {};
	let duration = 0;
	for (const task of sorted) {
		let earliestStart = 0;
		for (const dep of task.dependsOn) {
			const finish = slots[dep]?.earliestFinish ?? 0;
			if (finish > earliestStart) earliestStart = finish;
		}
		const earliestFinish = earliestStart + task.likely;
		if (earliestFinish > duration) duration = earliestFinish;
		slots[task.id] = { earliestStart, earliestFinish, slack: 0, critical: false };
	}

	// A task must finish before the earliest of the latest starts of the tasks that need it.
	const latestFinish: Record<string, number> = {};
	for (let at = sorted.length - 1; at >= 0; at--) {
		const task = sorted[at];
		const slot = slots[task.id];
		const latestStart = (latestFinish[task.id] ?? duration) - task.likely;
		slot.slack = latestStart - slot.earliestStart;
		slot.critical = slot.slack === 0;
		for (const dep of task.dependsOn) {
			if (latestStart < (latestFinish[dep] ?? duration)) latestFinish[dep] = latestStart;
		}
	}
	return { duration, slots };
}

export function isCriticalLink(slots: Record<string, Slot>, fromId: string, toId: string): boolean {
	const from = slots[fromId];
	const to = slots[toId];
	return from.critical && to.critical && from.earliestFinish === to.earliestStart;
}
