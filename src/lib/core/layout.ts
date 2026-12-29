import { order } from './plan.ts';
import type { Task } from './schemas.ts';

export const COL = 96;
export const ROW = 40;
export const NODE_W = 64;
export const NODE_H = 28;
export const PAD = 16;
export const LANE_LABEL = 24;

// One lane per workstream, one column per depth (the longest chain of dependencies behind a
// task), and tasks that share a lane and a depth stacked in rows.
export function layout(tasks: readonly Task[], laneIds: readonly string[]) {
	const depth: Record<string, number> = {};
	let largestDepth = 0;
	for (const task of order(tasks).sorted) {
		let d = 0;
		for (const dep of task.dependsOn) {
			const next = (depth[dep] ?? -1) + 1;
			if (next > d) d = next;
		}
		depth[task.id] = d;
		if (d > largestDepth) largestDepth = d;
	}

	// The row of a task is the number of earlier tasks in the same lane and depth.
	const used: Record<string, number> = {};
	const row: Record<string, number> = {};
	const rows: Record<string, number> = {};
	for (const task of tasks) {
		const key = `${task.workstream} ${depth[task.id]}`;
		row[task.id] = used[key] ?? 0;
		used[key] = row[task.id] + 1;
		if (used[key] > (rows[task.workstream] ?? 0)) rows[task.workstream] = used[key];
	}

	const lanes: { id: string; y: number; height: number }[] = [];
	let y = PAD;
	for (const id of laneIds) {
		const height = LANE_LABEL + (rows[id] ?? 1) * ROW;
		lanes.push({ id, y, height });
		y += height;
	}
	const laneY = new Map(lanes.map((lane) => [lane.id, lane.y]));

	const nodes = tasks.map((task) => ({
		id: task.id,
		lane: task.workstream,
		depth: depth[task.id],
		x: PAD + depth[task.id] * COL,
		y: (laneY.get(task.workstream) ?? PAD) + LANE_LABEL + row[task.id] * ROW
	}));
	const at = new Map(nodes.map((node) => [node.id, node]));

	const links = nodes.flatMap((node, i) =>
		tasks[i].dependsOn.flatMap((dep) => {
			const from = at.get(dep);
			return from
				? [
						{
							from: dep,
							to: node.id,
							x1: from.x + NODE_W,
							y1: from.y + NODE_H / 2,
							x2: node.x,
							y2: node.y + NODE_H / 2
						}
					]
				: [];
		})
	);

	return {
		width: 2 * PAD + largestDepth * COL + NODE_W,
		height: y + PAD,
		lanes,
		nodes,
		links
	};
}
