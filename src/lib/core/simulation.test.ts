import { describe, expect, it } from 'vitest';
import { forecast } from './forecast.ts';
import { lehmer } from './generator.ts';
import type { Design } from './grading.ts';
import { order } from './plan.ts';
import { schedule } from './schedule.ts';
import { TaskSchema } from './schemas.ts';
import {
	DESIGN,
	actualDurations,
	actuals,
	calibrate,
	count,
	forecasts,
	plans,
	scaled
} from './simulation.ts';

// A small design with its own seeds. DESIGN itself is never run here.
const SMALL: Design = { ...DESIGN, programs: 6, planSeed: 1, truthSeed: 2, forecastSeed: 3, trials: 40 };
const IDS = Array.from({ length: 30 }, (_, i) => (i < 9 ? `T0${i + 1}` : `T${i + 1}`));

describe('DESIGN', () => {
	it('holds the constants fixed before the first run', () => {
		expect([2000, 1000, 500, 200]).toContain(DESIGN.trials);
		expect(DESIGN).toEqual({
			programs: 400,
			workstreams: 5,
			tasksPerWorkstream: 6,
			planSeed: 20261230,
			truthSeed: 20261231,
			forecastSeed: 20270000,
			trials: DESIGN.trials,
			optimismPercent: 10,
			slipPercent: 20,
			unplannedOneIn: 20,
			unplannedMaxDays: 5
		});
	});
});

describe('scaled', () => {
	it('applies a percentage and rounds half up to a whole day, never below one', () => {
		// floor((7 * 110 + 50) / 100) = floor(8.2) = 8.
		expect(scaled(7, 110)).toBe(8);
		// 5.5 rounds up: floor(600 / 100) = 6.
		expect(scaled(5, 110)).toBe(6);
		// floor((180 + 50) / 100) = 2.
		expect(scaled(2, 90)).toBe(2);
		// floor(140 / 100) = 1.
		expect(scaled(1, 90)).toBe(1);
		// floor(440 / 100) = 4.
		expect(scaled(3, 130)).toBe(4);
		// floor(90 / 100) = 0, raised to 1.
		expect(scaled(1, 40)).toBe(1);
	});
});

describe('count', () => {
	it('counts the programs whose actual duration is at or under each forecast value', () => {
		// Actual 10 against (10, 12, 9): at the 50th (a tie counts) and the 80th, over the naive.
		// Actual 12 against (11, 12, 11): the 80th only.
		// Actual 15 against (14, 16, 15): the 80th and the naive.
		// Actual 9 against (10, 11, 8): the 50th and the 80th.
		const forecastList = [
			{ p50: 10, p80: 12, naive: 9 },
			{ p50: 11, p80: 12, naive: 11 },
			{ p50: 14, p80: 16, naive: 15 },
			{ p50: 10, p80: 11, naive: 8 }
		];
		expect(count([10, 12, 15, 9], forecastList)).toEqual({
			of: 4,
			atOrUnderP50: 2,
			atOrUnderP80: 4,
			atOrUnderNaive: 1
		});
	});
});

describe('plans', () => {
	const all = plans(SMALL);

	it('builds valid plans by the rules of the bundled program', () => {
		expect(all).toHaveLength(6);
		for (const tasks of all) {
			expect(tasks.map((task) => task.id)).toEqual(IDS);
			for (const task of tasks) expect(TaskSchema.safeParse(task).success).toBe(true);
			expect(order(tasks).cyclic).toEqual([]);
			const status = new Map(tasks.map((task) => [task.id, task.status]));
			tasks.forEach((task, i) => {
				for (const dep of task.dependsOn) expect(IDS.indexOf(dep)).toBeLessThan(i);
				if (i < 29) {
					expect(tasks.slice(i + 1).some((later) => later.dependsOn.includes(task.id))).toBe(true);
				}
				if (task.status === 'done') {
					for (const dep of task.dependsOn) expect(status.get(dep)).toBe('done');
				}
			});
			expect(tasks[29].dependsOn).toEqual(expect.arrayContaining(['T26', 'T27', 'T28', 'T29']));
			for (const w of ['w1', 'w2', 'w3', 'w4', 'w5']) {
				expect(tasks.filter((task) => task.workstream === w)).toHaveLength(6);
			}
		}
	});

	it('is the same on every call', () => {
		expect(plans(SMALL)).toEqual(all);
	});

	it('does not read the truth side, and neither do the forecasts', () => {
		const other: Design = {
			...SMALL,
			truthSeed: 99,
			optimismPercent: 50,
			slipPercent: 5,
			unplannedOneIn: 2,
			unplannedMaxDays: 9
		};
		expect(plans(other)).toEqual(all);
		expect(forecasts(other, all)).toEqual(forecasts(SMALL, all));
	});
});

describe('actualDurations', () => {
	const all = plans(SMALL);
	const pairs = (durations: number[][]) =>
		all.flatMap((tasks, at) => tasks.map((task, i) => ({ task, actual: durations[at][i] })));

	it('gives whole days, at least one, and the likely value for a done task', () => {
		const durations = actualDurations(SMALL, all);
		expect(durations.map((list) => list.length)).toEqual([30, 30, 30, 30, 30, 30]);
		for (const { task, actual } of pairs(durations)) {
			expect(Number.isInteger(actual)).toBe(true);
			expect(actual).toBeGreaterThanOrEqual(1);
			if (task.status === 'done') expect(actual).toBe(task.likely);
		}
	});

	it('stays inside the estimates plus the unplanned work when nothing else is added', () => {
		for (const { task, actual } of pairs(
			actualDurations({ ...SMALL, optimismPercent: 0, slipPercent: 0 }, all)
		)) {
			if (task.status === 'done') continue;
			expect(actual).toBeGreaterThanOrEqual(task.optimistic);
			expect(actual).toBeLessThanOrEqual(task.pessimistic + SMALL.unplannedMaxDays);
		}
	});

	it('doubles every remaining task when the estimates are optimistic by 100%', () => {
		for (const { task, actual } of pairs(
			actualDurations({ ...SMALL, optimismPercent: 100, slipPercent: 0 }, all)
		)) {
			if (task.status !== 'done') expect(actual).toBeGreaterThanOrEqual(2 * task.optimistic);
		}
	});

	it('is the same on every call and differs for another truth seed', () => {
		expect(actualDurations(SMALL, all)).toEqual(actualDurations(SMALL, all));
		expect(actualDurations({ ...SMALL, truthSeed: 5 }, all)).not.toEqual(actualDurations(SMALL, all));
	});

	it('gives all tasks of a workstream the same slip', () => {
		// Every estimate 100 and every remaining task adding exactly 1 day: the actual duration
		// is 100 + slip + 1, so 81 to 121, and shows the slip directly.
		const design = { ...SMALL, optimismPercent: 0, unplannedOneIn: 1, unplannedMaxDays: 1 };
		const flat = all.map((tasks) =>
			tasks.map((task) => ({ ...task, optimistic: 100, likely: 100, pessimistic: 100 }))
		);
		const durations = actualDurations(design, flat);
		const slips: number[] = [];
		flat.forEach((tasks, at) => {
			for (let w = 0; w < 5; w++) {
				const seen = new Set(
					tasks.flatMap((task, i) => (i % 5 === w && task.status !== 'done' ? [durations[at][i]] : []))
				);
				expect(seen.size).toBe(1);
				for (const value of seen) {
					expect(value).toBeGreaterThanOrEqual(81);
					expect(value).toBeLessThanOrEqual(121);
					slips.push(value);
				}
			}
		});
		expect(slips).toHaveLength(30);
		expect(new Set(slips).size).toBeGreaterThan(1);
	});
});

describe('actuals', () => {
	it('is the longest path through each plan with the actual durations', () => {
		const all = plans(SMALL);
		const durations = actualDurations(SMALL, all);
		expect(actuals(SMALL, all)).toEqual(
			all.map(
				(tasks, at) =>
					schedule(tasks.map((task, i) => ({ ...task, likely: durations[at][i] }))).duration
			)
		);
	});
});

describe('forecasts', () => {
	it('forecasts each program from its plan with its own seeded sequence', () => {
		const all = plans(SMALL);
		expect(forecasts(SMALL, all)).toEqual(
			all.map((tasks, i) => {
				const { p50, p80, naive } = forecast(tasks, lehmer(3 + i), 40);
				return { p50, p80, naive };
			})
		);
	});

	it('leaves the plans and the actual durations alone when the number of runs changes', () => {
		const fewer = { ...SMALL, trials: 10 };
		const all = plans(SMALL);
		expect(plans(fewer)).toEqual(all);
		expect(actualDurations(fewer, all)).toEqual(actualDurations(SMALL, all));
	});
});

describe('calibrate', () => {
	it('returns four whole counts over the programs of a small design', () => {
		const result = calibrate(SMALL);
		expect(Object.keys(result)).toEqual(['of', 'atOrUnderP50', 'atOrUnderP80', 'atOrUnderNaive']);
		expect(result.of).toBe(6);
		for (const value of Object.values(result)) {
			expect(Number.isInteger(value)).toBe(true);
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThanOrEqual(6);
		}
		expect(JSON.stringify(result)).not.toMatch(/null|NaN|\./);
	});
});
