import { describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import { checkProgram, order } from './plan.ts';

type Sketch = { id: string; dependsOn?: string[]; owner?: string } & Record<string, unknown>;

// A few hand-made tasks wrapped in an otherwise valid program.
function plan(tasks: Sketch[], finishId: string) {
	return {
		name: 'Hand-made plan',
		workstreams: [{ id: 'w', name: 'Workstream' }],
		tasks: tasks.map((task) => ({
			name: `Task ${task.id}`,
			workstream: 'w',
			owner: 'Ada B.',
			status: 'not started',
			launchBlocking: false,
			optimistic: 1,
			likely: 2,
			pessimistic: 3,
			dependsOn: [],
			...task
		})),
		finishId,
		risks: [],
		metrics: [],
		previous: { taskStatus: {}, metricValue: {} }
	};
}

const chain: Sketch[] = [{ id: 'A' }, { id: 'B', dependsOn: ['A'] }, { id: 'C', dependsOn: ['B'] }];

describe('checkProgram', () => {
	it('accepts a valid chain', () => {
		const result = checkProgram(plan(chain, 'C'));
		expect(result.problems).toEqual([]);
		expect(result.program?.tasks.map((task) => task.id)).toEqual(['A', 'B', 'C']);
	});

	it('names only the tasks on a cycle', () => {
		const result = checkProgram(
			plan(
				[
					{ id: 'E' },
					{ id: 'A', dependsOn: ['C', 'E'] },
					{ id: 'B', dependsOn: ['A'] },
					{ id: 'C', dependsOn: ['B'] },
					{ id: 'D', dependsOn: ['C'] }
				],
				'D'
			)
		);
		expect(result.problems).toEqual([
			{
				kind: 'cycle',
				taskIds: ['A', 'B', 'C'],
				message: 'These tasks depend on each other in a cycle: A, B, C.'
			}
		]);
	});

	it('names the tasks without an owner', () => {
		const result = checkProgram(
			plan(
				[
					{ id: 'A', owner: '' },
					{ id: 'B', dependsOn: ['A'] },
					{ id: 'C', dependsOn: ['B'], owner: '   ' }
				],
				'C'
			)
		);
		expect(result.problems).toEqual([
			{ kind: 'missing-owner', taskIds: ['A', 'C'], message: 'These tasks have no owner: A, C.' }
		]);
	});

	it('names the tasks that do not lead to the finish task', () => {
		const result = checkProgram(
			plan([{ id: 'A' }, { id: 'B', dependsOn: ['A'] }, { id: 'C' }, { id: 'D', dependsOn: ['C'] }], 'B')
		);
		expect(result.problems).toEqual([
			{
				kind: 'unreachable',
				taskIds: ['C', 'D'],
				message: 'These tasks do not lead to the finish task B: C, D.'
			}
		]);
	});

	it('names the tasks with an unknown dependency', () => {
		const result = checkProgram(plan([{ id: 'A', dependsOn: ['Z'] }, { id: 'B', dependsOn: ['A'] }], 'B'));
		expect(result.problems).toEqual([
			{
				kind: 'unknown-dependency',
				taskIds: ['A'],
				message: 'These tasks depend on a task that is not in the plan: A.'
			}
		]);
	});

	it('reports a finish task that is not in the plan', () => {
		const result = checkProgram(plan(chain, 'Z'));
		expect(result.problems).toEqual([
			{ kind: 'shape', taskIds: [], message: 'The finish task Z is not in the plan.' }
		]);
	});

	it('reports two faults at once, the missing owner first', () => {
		const result = checkProgram(
			plan(
				[
					{ id: 'A', dependsOn: ['B'], owner: '' },
					{ id: 'B', dependsOn: ['A'] },
					{ id: 'C', dependsOn: ['B'] }
				],
				'C'
			)
		);
		expect(result.problems.map((problem) => problem.kind)).toEqual(['missing-owner', 'cycle']);
		expect(result.problems.map((problem) => problem.taskIds)).toEqual([['A'], ['A', 'B']]);
	});

	it('rejects a wrong shape before any structure check', () => {
		const fractional = checkProgram(plan([{ id: 'A', likely: 2.5 }], 'A'));
		expect(fractional.program).toBeNull();
		expect(fractional.problems.every((problem) => problem.kind === 'shape')).toBe(true);
		expect(fractional.problems.some((problem) => problem.message.includes('tasks.0.likely'))).toBe(
			true
		);

		for (const fault of [{ optimistic: 5 }, { status: 'blocked' }, { colour: 'red' }]) {
			const result = checkProgram(plan([{ id: 'A', ...fault }], 'A'));
			expect(result.program).toBeNull();
			expect(result.problems.length).toBeGreaterThan(0);
			expect(result.problems.every((problem) => problem.kind === 'shape')).toBe(true);
		}
	});

	it('passes the bundled program', () => {
		const result = checkProgram(PROGRAM);
		expect(result.problems).toEqual([]);
		expect(result.program).toEqual(PROGRAM);
	});
});

describe('order', () => {
	it('puts every task after its dependencies', () => {
		const tasks = checkProgram(plan([chain[2], chain[0], chain[1]], 'C')).program?.tasks ?? [];
		const { sorted, cyclic } = order(tasks);
		expect(sorted.map((task) => task.id)).toEqual(['A', 'B', 'C']);
		expect(cyclic).toEqual([]);
	});
});
