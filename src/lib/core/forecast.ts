// The forecasting method. It is fixed: it is not changed once its calibration has been measured.
import { lehmer } from './generator.ts';
import { order } from './plan.ts';
import { schedule } from './schedule.ts';
import type { Task } from './schemas.ts';

export const FORECAST_SEED = 20261229;
export const TRIALS = 2000;

export type Forecast = {
	trials: number;
	p50: number;
	p80: number;
	naive: number;
	criticality: Record<string, number>;
};

// One duration in whole working days, from optimistic to pessimistic and most often likely.
// Always three calls. A remainder of a generator value is used as it is; its very small bias
// is not corrected.
export function draw(
	task: Pick<Task, 'optimistic' | 'likely' | 'pessimistic'>,
	next: () => number
): number {
	const low = task.likely - task.optimistic;
	const high = task.pessimistic - task.likely;
	const k = next();
	const u = next();
	const v = next();
	if (low + high === 0) return task.likely;
	if (k % (low + high) < low) {
		const a = u % (low + 1);
		const b = v % (low + 1);
		return task.optimistic + (a > b ? a : b);
	}
	const a = u % (high + 1);
	const b = v % (high + 1);
	return task.likely + (a < b ? a : b);
}

// The smallest value that at least percent% of the ascending entries are at or under.
export function percentile(sorted: readonly number[], percent: number): number {
	return sorted[Math.floor((sorted.length * percent + 99) / 100) - 1];
}

export function forecast(tasks: readonly Task[], next: () => number, trials: number): Forecast {
	const { sorted, cyclic } = order(tasks);
	if (cyclic.length) throw new Error('A plan with a dependency cycle has no schedule.');
	const naive = schedule(tasks).duration;

	// Positions in the plan, worked out once: the dependency order and each task's dependencies.
	const position = new Map(tasks.map((task, at) => [task.id, at]));
	const sequence = sorted.map((task) => position.get(task.id) ?? 0);
	const needs = tasks.map((task) =>
		task.dependsOn.flatMap((dep) => {
			const at = position.get(dep);
			return at === undefined ? [] : [at];
		})
	);

	const length = tasks.map(() => 0);
	const start = tasks.map(() => 0);
	const finish = tasks.map(() => 0);
	const latestFinish = tasks.map(() => 0);
	const hits = tasks.map(() => 0);
	const durations: number[] = [];

	for (let run = 0; run < trials; run++) {
		// A done task takes its likely value; the plan records no other duration for it.
		for (let at = 0; at < tasks.length; at++) {
			const task = tasks[at];
			length[at] = task.status === 'done' ? task.likely : draw(task, next);
		}
		let duration = 0;
		for (const at of sequence) {
			let earliest = 0;
			for (const dep of needs[at]) if (finish[dep] > earliest) earliest = finish[dep];
			start[at] = earliest;
			finish[at] = earliest + length[at];
			if (finish[at] > duration) duration = finish[at];
		}
		// A task must finish before the earliest of the latest starts of the tasks that need it.
		latestFinish.fill(duration);
		for (let i = sequence.length - 1; i >= 0; i--) {
			const at = sequence[i];
			const latestStart = latestFinish[at] - length[at];
			if (latestStart === start[at]) hits[at]++;
			for (const dep of needs[at]) if (latestStart < latestFinish[dep]) latestFinish[dep] = latestStart;
		}
		durations.push(duration);
	}

	durations.sort((a, b) => a - b);
	return {
		trials,
		p50: percentile(durations, 50),
		p80: percentile(durations, 80),
		naive,
		criticality: Object.fromEntries(tasks.map((task, at) => [task.id, hits[at]]))
	};
}

// Every call starts a new sequence from the seed, so the result is the same on every call.
export function programForecast(tasks: readonly Task[]): Forecast {
	return forecast(tasks, lehmer(FORECAST_SEED), TRIALS);
}
