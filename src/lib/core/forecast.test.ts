import { describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import { ranked } from './counts.ts';
import { TRIALS, draw, forecast, percentile, programForecast } from './forecast.ts';
import { generate, lehmer } from './generator.ts';
import { schedule } from './schedule.ts';
import type { Status, Task } from './schemas.ts';

const task = (
	id: string,
	[optimistic, likely, pessimistic]: [number, number, number],
	dependsOn: string[] = [],
	status: Status = 'not started'
): Task => ({
	id,
	name: `Task ${id}`,
	workstream: 'w',
	owner: 'Ada B.',
	status,
	launchBlocking: false,
	optimistic,
	likely,
	pessimistic,
	dependsOn
});

// Returns the listed values in turn, counts its calls and throws when it runs out.
function scripted(values: number[]): { next: () => number; calls: () => number } {
	let at = 0;
	return {
		next: () => {
			if (at >= values.length) throw new Error('The script ran out.');
			return values[at++];
		},
		calls: () => at
	};
}

function counting(): { next: () => number; calls: () => number } {
	let calls = 0;
	return { next: () => ++calls, calls: () => calls };
}

describe('draw', () => {
	// Estimates 2 / 4 / 8: 2 steps below the likely value, 4 above, so k is taken modulo 6.
	const t = task('T', [2, 4, 8]);

	it('gives the hand-computed value for each scripted k, u, v', () => {
		// k 0 < 2, low side: 2 + the larger of 1 % 3 = 1 and 2 % 3 = 2, so 4.
		expect(draw(t, scripted([0, 1, 2]).next)).toBe(4);
		// k 1 < 2, low side: 2 + the larger of 0 and 0, so 2.
		expect(draw(t, scripted([1, 0, 0]).next)).toBe(2);
		// k 7 % 6 = 1 < 2, low side: 2 + the larger of 3 % 3 = 0 and 1 % 3 = 1, so 3.
		expect(draw(t, scripted([7, 3, 1]).next)).toBe(3);
		// k 2 is not below 2, high side: 4 + the smaller of 5 % 5 = 0 and 9 % 5 = 4, so 4.
		expect(draw(t, scripted([2, 5, 9]).next)).toBe(4);
		// k 5, high side: 4 + the smaller of 4 % 5 = 4 and 9 % 5 = 4, so 8.
		expect(draw(t, scripted([5, 4, 9]).next)).toBe(8);
	});

	it('makes three calls even when the estimates are equal', () => {
		const script = scripted([4, 5, 6]);
		expect(draw(task('T', [5, 5, 5]), script.next)).toBe(5);
		expect(script.calls()).toBe(3);
	});

	it('never goes below the optimistic value when it equals the likely one', () => {
		// 3 / 3 / 6: no step below, so k % 3 is never below 0 and every draw is on the high side.
		for (let k = 0; k <= 5; k++) {
			for (let u = 0; u <= 3; u++) {
				expect(draw(task('T', [3, 3, 6]), scripted([k, u, 3 - u]).next)).toBeGreaterThanOrEqual(3);
			}
		}
	});

	it('has the hand-computed distribution over every k, u and v', () => {
		// 6 values of k, 15 of u, 15 of v: 1350 triples.
		// Low side, k 0 and 1: 2 * 225 = 450 triples. u % 3 and v % 3 are each even over 0, 1, 2,
		// and the larger of two is 0, 1, 2 in the shares 1, 3, 5 of 9: 50, 150, 250.
		// High side, k 2 to 5: 4 * 225 = 900 triples. u % 5 and v % 5 are each even over 0 to 4,
		// and the smaller of two is 0, 1, 2, 3, 4 in the shares 9, 7, 5, 3, 1 of 25:
		// 324, 252, 180, 108, 36. The likely value 4 gets 250 + 324 = 574.
		const seen: Record<number, number> = {};
		for (let k = 0; k <= 5; k++) {
			for (let u = 0; u <= 14; u++) {
				for (let v = 0; v <= 14; v++) {
					const value = draw(t, scripted([k, u, v]).next);
					seen[value] = (seen[value] ?? 0) + 1;
				}
			}
		}
		expect(seen).toEqual({ 2: 50, 3: 150, 4: 574, 5: 252, 6: 180, 7: 108, 8: 36 });
	});
});

describe('percentile', () => {
	it('gives the smallest value that the given share of the entries are at or under', () => {
		// 10 entries: floor((500 + 99) / 100) = 5, the 5th; floor((800 + 99) / 100) = 8, the 8th.
		const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
		expect(percentile(ten, 50)).toBe(5);
		expect(percentile(ten, 80)).toBe(8);
		// 3 entries: floor(249 / 100) = 2, the 2nd; floor(339 / 100) = 3, the 3rd.
		expect(percentile([1, 2, 3], 50)).toBe(2);
		expect(percentile([1, 2, 3], 80)).toBe(3);
		// 1 entry: floor(149 / 100) = 1 and floor(179 / 100) = 1.
		expect(percentile([7], 50)).toBe(7);
		expect(percentile([7], 80)).toBe(7);
	});
});

describe('forecast', () => {
	// The hand-worked plan of the schedule tests, with no spread: A 0..3, B 0..2, C 3..7,
	// D 3..4, F 2..5, E 7..9. Every run takes 9 days and A, C and E have no slack.
	const flat = (status: Status = 'not started') => [
		task('A', [3, 3, 3], [], status),
		task('B', [2, 2, 2], [], status),
		task('C', [4, 4, 4], ['A'], status),
		task('D', [1, 1, 1], ['A', 'B'], status),
		task('F', [3, 3, 3], ['B'], status),
		task('E', [2, 2, 2], ['C', 'D', 'F'], status)
	];
	const FLAT = {
		trials: 7,
		p50: 9,
		p80: 9,
		naive: 9,
		criticality: { A: 7, B: 0, C: 7, D: 0, F: 0, E: 7 }
	};

	it('gives the hand-computed result when no task has a spread', () => {
		const counter = counting();
		const result = forecast(flat(), counter.next, 7);
		expect(result).toEqual(FLAT);
		expect(Object.keys(result.criticality)).toEqual(['A', 'B', 'C', 'D', 'F', 'E']);
		// 6 tasks, 3 calls each, 7 runs.
		expect(counter.calls()).toBe(126);
	});

	it('draws nothing for a done task', () => {
		const counter = counting();
		expect(forecast(flat('done'), counter.next, 7)).toEqual(FLAT);
		expect(counter.calls()).toBe(0);
	});

	it('does not depend on the order of the tasks when nothing is drawn', () => {
		const result = forecast(flat().reverse(), counting().next, 7);
		expect(result).toEqual(FLAT);
	});

	// X 1 / 2 / 3 (k modulo 2, one step either side), Y 2 / 2 / 4 (always the high side, two
	// steps), Z 1 / 1 / 1 after X and Y (always 1, three calls all the same).
	const spread = (x: Status = 'not started', y: Status = 'not started') => [
		task('X', [1, 2, 3], [], x),
		task('Y', [2, 2, 4], [], y),
		task('Z', [1, 1, 1], ['X', 'Y'])
	];
	// Nine values a run, in the order X, Y, Z.
	// Run 1: X k 0 low, 1 + larger(0, 0) = 1. Y 2 + smaller(0, 0) = 2. Finish 2 + 1 = 3.
	//        Critical Y and Z (X has a day of slack).
	// Run 2: X k 1 high, 2 + smaller(1, 1) = 3. Y 2 + smaller(1, 2) = 3. Finish 4.
	//        Critical X, Y and Z.
	// Run 3: X k 0 low, 1 + larger(1, 0) = 2. Y 2 + smaller(2, 2) = 4. Finish 5. Critical Y and Z.
	// Run 4: X k 1 high, 3. Y 2 + smaller(0, 2) = 2. Finish 4. Critical X and Z.
	// Sorted 3, 4, 4, 5: the 50th percentile is the 2nd (floor(299 / 100) = 2), 4; the 80th is
	// the 4th (floor(419 / 100) = 4), 5. Naive: X 2, Y 2, Z 1, so 3.
	const SCRIPT = [
		[0, 0, 0, 0, 0, 0, 0, 0, 0],
		[1, 1, 1, 0, 1, 2, 0, 0, 0],
		[0, 1, 0, 0, 2, 2, 0, 0, 0],
		[1, 1, 1, 0, 0, 2, 0, 0, 0]
	].flat();
	const SPREAD = { trials: 4, p50: 4, p80: 5, naive: 3, criticality: { X: 2, Y: 3, Z: 4 } };

	it('gives the hand-computed result over four scripted runs', () => {
		const script = scripted(SCRIPT);
		expect(forecast(spread(), script.next, 4)).toEqual(SPREAD);
		expect(script.calls()).toBe(36);
	});

	it('fixes a done task at its likely value and draws the others', () => {
		// X is 2 in every run; a run uses 6 values, so 5 runs use 30.
		const counter = counting();
		const result = forecast(spread('done'), counter.next, 5);
		expect(counter.calls()).toBe(30);
		// Y is at least 2 and so never shorter than X: Y and Z are critical in every run.
		expect(result.criticality.Z).toBe(5);
		expect(result.criticality.Y).toBe(5);
	});

	it('draws a task in progress like one not started', () => {
		expect(forecast(spread('in progress', 'in progress'), scripted(SCRIPT).next, 4)).toEqual(
			SPREAD
		);
	});

	it('refuses a plan with a cycle before any draw', () => {
		const counter = counting();
		const cycle = [task('A', [1, 2, 3], ['B']), task('B', [1, 2, 3], ['A'])];
		expect(() => forecast(cycle, counter.next, 3)).toThrow(
			'A plan with a dependency cycle has no schedule.'
		);
		expect(counter.calls()).toBe(0);
	});

	it('agrees with the schedule of the drawn durations, run by run, on the bundled program', () => {
		for (let seed = 1; seed <= 20; seed++) {
			const next = lehmer(seed);
			const drawn = PROGRAM.tasks.map((t) =>
				t.status === 'done' ? t : { ...t, likely: draw(t, next) }
			);
			const { duration, slots } = schedule(drawn);
			const result = forecast(PROGRAM.tasks, lehmer(seed), 1);
			expect(result.p50).toBe(duration);
			expect(result.p80).toBe(duration);
			expect(result.criticality).toEqual(
				Object.fromEntries(PROGRAM.tasks.map((t) => [t.id, slots[t.id].critical ? 1 : 0]))
			);
		}
	});
});

describe('programForecast', () => {
	it('is the same on every call and counts every task over all the runs', () => {
		const result = programForecast(PROGRAM.tasks);
		expect(programForecast(PROGRAM.tasks)).toEqual(result);
		expect(result.trials).toBe(2000);
		expect(TRIALS).toBe(2000);
		expect(result.naive).toBe(schedule(PROGRAM.tasks).duration);
		expect(result.p50).toBeLessThanOrEqual(result.p80);
		expect(Object.keys(result.criticality)).toEqual(PROGRAM.tasks.map((t) => t.id));
		expect(PROGRAM.tasks).toHaveLength(60);
		for (const count of Object.values(result.criticality)) {
			expect(Number.isInteger(count)).toBe(true);
			expect(count).toBeGreaterThanOrEqual(0);
			expect(count).toBeLessThanOrEqual(2000);
		}
		// Every task leads to the finish task, so it ends every run.
		expect(result.criticality[PROGRAM.finishId]).toBe(2000);
	});

	it('leaves the bundled program as generated', () => {
		programForecast(PROGRAM.tasks);
		expect(PROGRAM).toEqual(generate());
	});
});

// Recorded from the first run that passed the checks above.
describe('the forecast of the bundled program', () => {
	it('is pinned', () => {
		const result = programForecast(PROGRAM.tasks);
		expect(result.p50).toBe(92);
		expect(result.p80).toBe(96);
		expect(result.naive).toBe(81);
		expect(ranked(result.criticality).slice(0, 5)).toEqual([
			{ id: 'T60', count: 2000 },
			{ id: 'T02', count: 1763 },
			{ id: 'T07', count: 1763 },
			{ id: 'T17', count: 1763 },
			{ id: 'T22', count: 1763 }
		]);
	});
});
