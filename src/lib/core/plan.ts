import { ProgramSchema, type Program, type Task } from './schemas.ts';

export type Problem = {
	kind: 'shape' | 'unknown-dependency' | 'missing-owner' | 'cycle' | 'unreachable';
	taskIds: string[];
	message: string;
};

// Kahn's algorithm in plan order. It ends on any graph: what it cannot place is on a cycle or
// behind one. A dependency on an id that is not in the plan is ignored.
export function order(tasks: readonly Task[]): { sorted: Task[]; cyclic: string[] } {
	const ids = new Set(tasks.map((task) => task.id));
	const waiting = new Map(
		tasks.map((task) => [task.id, new Set(task.dependsOn.filter((dep) => ids.has(dep)))])
	);
	const sorted: Task[] = [];
	const queue = tasks.filter((task) => waiting.get(task.id)?.size === 0);
	for (let at = 0; at < queue.length; at++) {
		const placed = queue[at];
		sorted.push(placed);
		for (const task of tasks) {
			const needs = waiting.get(task.id);
			if (needs?.delete(placed.id) && needs.size === 0) queue.push(task);
		}
	}

	// Of the tasks left over, drop those nothing else left over depends on, until none drops:
	// they sit behind a cycle, not on it.
	const done = new Set(sorted.map((task) => task.id));
	let left = tasks.filter((task) => !done.has(task.id));
	for (;;) {
		const needed = new Set(left.flatMap((task) => task.dependsOn));
		const kept = left.filter((task) => needed.has(task.id));
		if (kept.length === left.length) break;
		left = kept;
	}
	return { sorted, cyclic: left.map((task) => task.id) };
}

export function checkProgram(input: unknown): { program: Program | null; problems: Problem[] } {
	const parsed = ProgramSchema.safeParse(input);
	if (!parsed.success) {
		return {
			program: null,
			problems: parsed.error.issues.map((issue) => ({
				kind: 'shape',
				taskIds: [],
				message: `${issue.path.join('.')}: ${issue.message}`
			}))
		};
	}
	const program = parsed.data;
	const { tasks, finishId } = program;
	const byId = new Map(tasks.map((task) => [task.id, task]));
	const problems: Problem[] = [];
	const report = (kind: Problem['kind'], text: string, found: readonly Task[]) => {
		const taskIds = found.map((task) => task.id);
		if (taskIds.length) problems.push({ kind, taskIds, message: `${text}: ${taskIds.join(', ')}.` });
	};

	const finish = byId.get(finishId);
	if (!finish) {
		problems.push({
			kind: 'shape',
			taskIds: [],
			message: `The finish task ${finishId} is not in the plan.`
		});
	}
	report(
		'unknown-dependency',
		'These tasks depend on a task that is not in the plan',
		tasks.filter((task) => task.dependsOn.some((dep) => !byId.has(dep)))
	);
	report(
		'missing-owner',
		'These tasks have no owner',
		tasks.filter((task) => task.owner.trim() === '')
	);
	const { cyclic } = order(tasks);
	report(
		'cycle',
		'These tasks depend on each other in a cycle',
		tasks.filter((task) => cyclic.includes(task.id))
	);
	if (finish) {
		// Walk the dependencies backwards from the finish task; what the walk misses does not lead to it.
		const leads = new Set([finish.id]);
		const stack = [finish];
		for (let task = stack.pop(); task; task = stack.pop()) {
			for (const dep of task.dependsOn) {
				const before = byId.get(dep);
				if (before && !leads.has(dep)) {
					leads.add(dep);
					stack.push(before);
				}
			}
		}
		report(
			'unreachable',
			`These tasks do not lead to the finish task ${finishId}`,
			tasks.filter((task) => !leads.has(task.id))
		);
	}
	return { program, problems };
}
