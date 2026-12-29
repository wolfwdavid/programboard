// The simulated programs: their plans (what a forecaster is given) and their actual durations
// (the truth record). The design was fixed before the first measurement. Only the two
// calibration tests may import this file.
import { draw, forecast } from './forecast.ts';
import { lehmer } from './generator.ts';
import type { Calibration, Design } from './grading.ts';
import { schedule } from './schedule.ts';
import type { Status, Task } from './schemas.ts';

export const DESIGN: Design = {
	programs: 400,
	workstreams: 5,
	tasksPerWorkstream: 6,
	planSeed: 20261230,
	truthSeed: 20261231,
	forecastSeed: 20270000,
	trials: 2000,
	optimismPercent: 10,
	slipPercent: 20,
	unplannedOneIn: 20,
	unplannedMaxDays: 5
};

const taskId = (i: number) => (i < 9 ? `T0${i + 1}` : `T${i + 1}`);

// The bundled program's rules, written again for a smaller plan: the generator is frozen and
// exports no smaller builder. One sequence for all programs.
export function plans(design: Design): Task[][] {
	const next = lehmer(design.planSeed);
	const pick = (n: number) => next() % n;
	const lanes = design.workstreams;
	const size = lanes * design.tasksPerWorkstream;
	const result: Task[][] = [];

	for (let program = 0; program < design.programs; program++) {
		// Seven draws per task, every draw made even when its value is not used.
		const drawn = [];
		const deps: number[][] = [];
		for (let i = 0; i < size; i++) {
			const w = i % lanes;
			const p = Math.floor(i / lanes);
			const likely = 2 + pick(9);
			const optimistic = likely - pick(Math.floor(likely / 2) + 1);
			const pessimistic = likely + 1 + pick(likely + 1);
			const a = pick(4);
			const c = pick(3);
			const o = pick(4);
			const q = pick(3);
			drawn.push({ optimistic, likely, pessimistic });

			const own: number[] = [];
			if (p > 0) {
				own.push(a === 0 && p >= 2 ? i - 2 * lanes : i - lanes);
				if (c === 0) {
					const position = p - 1 - q;
					own.push((position < 0 ? 0 : position) * lanes + ((w + 1 + o) % lanes));
				}
			}
			if (i === size - 1) for (let last = size - lanes; last < size - 1; last++) own.push(last);
			deps.push(own);
		}

		// A task nothing depends on is needed by the next task of its workstream.
		for (let i = 0; i < size - lanes; i++) {
			if (!deps.some((list) => list.includes(i))) deps[i + lanes].push(i);
		}
		const sorted = deps.map((list) =>
			list.filter((dep, at) => list.indexOf(dep) === at).sort((x, y) => x - y)
		);

		// How far each workstream has got.
		const front: number[] = [];
		for (let w = 0; w < lanes; w++) front.push(pick(3));
		const status: Status[] = [];
		for (let i = 0; i < size; i++) {
			const p = Math.floor(i / lanes);
			const f = front[i % lanes];
			const blocked = sorted[i].some((dep) => status[dep] !== 'done');
			status.push(blocked || p > f ? 'not started' : p < f ? 'done' : 'in progress');
		}

		result.push(
			drawn.map((estimates, i) => ({
				id: taskId(i),
				name: `Task ${taskId(i)}`,
				workstream: `w${(i % lanes) + 1}`,
				owner: 'Simulated',
				status: status[i],
				launchBlocking: false,
				...estimates,
				dependsOn: sorted[i].map(taskId)
			}))
		);
	}
	return result;
}

// A percentage applied and rounded half up to a whole day, never below one day.
export function scaled(value: number, percent: number): number {
	const days = Math.floor((value * percent + 50) / 100);
	return days < 1 ? 1 : days;
}

// The truth record: one whole number of working days per task. A richer process than the
// forecast assumes: the tasks of a workstream share one slip, the estimates run optimistic,
// and some tasks hide unplanned work that must finish before the task can.
export function actualDurations(design: Design, allPlans: readonly (readonly Task[])[]): number[][] {
	const next = lehmer(design.truthSeed);
	const pick = (n: number) => next() % n;
	return allPlans.map((tasks) => {
		const slip: number[] = [];
		for (let w = 0; w < design.workstreams; w++) {
			slip.push(pick(2 * design.slipPercent + 1) - design.slipPercent);
		}
		// Five draws per task, made even when not used.
		return tasks.map((task, i) => {
			const base = draw(task, next);
			const x = pick(design.unplannedOneIn);
			const e = 1 + pick(design.unplannedMaxDays);
			// The forecast and the truth agree on work already finished.
			if (task.status === 'done') return task.likely;
			const percent = 100 + design.optimismPercent + slip[i % design.workstreams];
			return scaled(base, percent) + (x === 0 ? e : 0);
		});
	});
}

// The longest path through each plan as it really went.
export function actuals(design: Design, allPlans: readonly (readonly Task[])[]): number[] {
	const durations = actualDurations(design, allPlans);
	return allPlans.map(
		(tasks, at) => schedule(tasks.map((task, i) => ({ ...task, likely: durations[at][i] }))).duration
	);
}

// Each program is forecast from its plan and nothing else.
export function forecasts(
	design: Design,
	allPlans: readonly (readonly Task[])[]
): { p50: number; p80: number; naive: number }[] {
	return allPlans.map((tasks, i) => {
		const { p50, p80, naive } = forecast(tasks, lehmer(design.forecastSeed + i), design.trials);
		return { p50, p80, naive };
	});
}

// A program counts for a line when its actual duration is at or under that forecast value.
export function count(
	actualList: readonly number[],
	forecastList: readonly { p50: number; p80: number; naive: number }[]
): Calibration {
	const result = { of: actualList.length, atOrUnderP50: 0, atOrUnderP80: 0, atOrUnderNaive: 0 };
	actualList.forEach((actual, i) => {
		if (actual <= forecastList[i].p50) result.atOrUnderP50++;
		if (actual <= forecastList[i].p80) result.atOrUnderP80++;
		if (actual <= forecastList[i].naive) result.atOrUnderNaive++;
	});
	return result;
}

export function calibrate(design: Design = DESIGN): Calibration {
	const p = plans(design);
	return count(actuals(design, p), forecasts(design, p));
}
