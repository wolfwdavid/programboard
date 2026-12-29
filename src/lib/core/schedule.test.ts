import { describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import type { Task } from './schemas.ts';
import { isCriticalLink, schedule } from './schedule.ts';

const task = (id: string, likely: number, dependsOn: string[] = []): Task => ({
	id,
	name: `Task ${id}`,
	workstream: 'w',
	owner: 'Ada B.',
	status: 'not started',
	launchBlocking: false,
	optimistic: 1,
	likely,
	pessimistic: likely + 1,
	dependsOn
});

// Worked by hand.
// Forward: A 0..3, B 0..2, C starts when A ends: 3..7, D after A (3) and B (2): 3..4,
// F after B: 2..5, E after C (7), D (4) and F (5): 7..9. The plan takes 9 days.
// Backward, latest start: E 9-2=7, C 7-4=3, D 7-1=6, F 7-3=4,
// A before C (3) and D (6): 3-3=0, B before D (6) and F (4): 4-2=2.
// Slack = latest start - earliest start: A 0, B 2, C 0, D 3, F 2, E 0.
const HAND = [
	task('A', 3),
	task('B', 2),
	task('C', 4, ['A']),
	task('D', 1, ['A', 'B']),
	task('F', 3, ['B']),
	task('E', 2, ['C', 'D', 'F'])
];
const EXPECTED = {
	A: { earliestStart: 0, earliestFinish: 3, slack: 0, critical: true },
	B: { earliestStart: 0, earliestFinish: 2, slack: 2, critical: false },
	C: { earliestStart: 3, earliestFinish: 7, slack: 0, critical: true },
	D: { earliestStart: 3, earliestFinish: 4, slack: 3, critical: false },
	F: { earliestStart: 2, earliestFinish: 5, slack: 2, critical: false },
	E: { earliestStart: 7, earliestFinish: 9, slack: 0, critical: true }
};

describe('schedule', () => {
	it('matches the hand-computed plan', () => {
		expect(schedule(HAND)).toEqual({ duration: 9, slots: EXPECTED });
	});

	it('finds the links of the critical path', () => {
		const { slots } = schedule(HAND);
		expect(isCriticalLink(slots, 'A', 'C')).toBe(true);
		expect(isCriticalLink(slots, 'C', 'E')).toBe(true);
		for (const [from, to] of [
			['A', 'D'],
			['B', 'D'],
			['B', 'F'],
			['D', 'E'],
			['F', 'E']
		]) {
			expect(isCriticalLink(slots, from, to), `${from} to ${to}`).toBe(false);
		}
	});

	it('does not depend on the order the tasks are listed in', () => {
		expect(schedule([...HAND].reverse())).toEqual({ duration: 9, slots: EXPECTED });
	});

	it('reads only the likely estimates', () => {
		const changed = HAND.map((item) => ({ ...item, optimistic: 1, pessimistic: 99 }));
		expect(schedule(changed)).toEqual(schedule(HAND));
	});

	it('refuses a plan with a cycle', () => {
		expect(() => schedule([task('A', 1, ['B']), task('B', 1, ['A'])])).toThrow(
			'A plan with a dependency cycle has no schedule.'
		);
	});
});

describe('the schedule of the bundled program', () => {
	const { duration, slots } = schedule(PROGRAM.tasks);
	const critical = PROGRAM.tasks.filter((item) => slots[item.id].critical);

	it('is consistent', () => {
		for (const item of PROGRAM.tasks) {
			const slot = slots[item.id];
			expect(Number.isInteger(slot.slack)).toBe(true);
			expect(slot.slack).toBeGreaterThanOrEqual(0);
			for (const dep of item.dependsOn) {
				expect(slot.earliestStart).toBeGreaterThanOrEqual(slots[dep].earliestFinish);
			}
		}
		expect(slots.T60.critical).toBe(true);
		expect(slots.T60.earliestFinish).toBe(duration);
		for (const item of critical) {
			if (item.dependsOn.length === 0) continue;
			expect(item.dependsOn.some((dep) => isCriticalLink(slots, dep, item.id))).toBe(true);
		}
		expect(critical.some((item) => item.dependsOn.length === 0)).toBe(true);
	});

	// Recorded from the first run that passed the checks above.
	it('is pinned', () => {
		expect(duration).toBe(81);
		expect(critical.map((item) => item.id)).toEqual([
			'T02',
			'T07',
			'T17',
			'T22',
			'T27',
			'T35',
			'T41',
			'T46',
			'T51',
			'T56',
			'T60'
		]);
	});
});
