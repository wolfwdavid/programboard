import { describe, expect, it } from 'vitest';
import { announcement, COLUMNS, visibleRows, type TaskRow, type View } from './task-rows.ts';

const row = (
	id: string,
	name: string,
	workstream: string,
	slack: number,
	critical: boolean
): TaskRow => ({
	id,
	name,
	workstream,
	owner: 'Ada B.',
	status: 'not started',
	optimistic: 1,
	likely: 2,
	pessimistic: 3,
	earliestStart: 0,
	earliestFinish: 2,
	slack,
	critical
});

const ROWS = [
	row('T1', 'Pear', 'North', 3, false),
	row('T2', 'Apple', 'South', 0, true),
	row('T3', 'Quince', 'North', 3, false),
	row('T4', 'Fig', 'South', 5, false),
	row('T5', 'Banana', 'North', 0, true)
];
const ALL: View = { workstream: '', criticalOnly: false, sortKey: 'id', descending: false };
const ids = (view: View) => visibleRows(ROWS, view).map((item) => item.id);

describe('visibleRows', () => {
	it('returns every row in plan order by default', () => {
		expect(visibleRows(ROWS, ALL)).toEqual(ROWS);
	});

	it('filters by workstream name', () => {
		expect(ids({ ...ALL, workstream: 'North' })).toEqual(['T1', 'T3', 'T5']);
	});

	it('filters to the critical path', () => {
		expect(ids({ ...ALL, criticalOnly: true })).toEqual(['T2', 'T5']);
		expect(ids({ ...ALL, criticalOnly: true, workstream: 'North' })).toEqual(['T5']);
	});

	it('sorts numbers both ways and keeps equal values in plan order', () => {
		expect(ids({ ...ALL, sortKey: 'slack' })).toEqual(['T2', 'T5', 'T1', 'T3', 'T4']);
		expect(ids({ ...ALL, sortKey: 'slack', descending: true })).toEqual([
			'T4',
			'T1',
			'T3',
			'T2',
			'T5'
		]);
	});

	it('sorts a text column and a yes-or-no column', () => {
		expect(ids({ ...ALL, sortKey: 'name' })).toEqual(['T2', 'T5', 'T4', 'T1', 'T3']);
		expect(ids({ ...ALL, sortKey: 'critical', descending: true })).toEqual([
			'T2',
			'T5',
			'T1',
			'T3',
			'T4'
		]);
	});

	it('does not change the list it is given', () => {
		const before = ROWS.map((item) => item.id);
		visibleRows(ROWS, { ...ALL, sortKey: 'slack', descending: true });
		expect(ROWS.map((item) => item.id)).toEqual(before);
	});
});

describe('announcement', () => {
	it('says how many rows are shown and how they are sorted', () => {
		expect(announcement(12, 60, 'Slack', false)).toBe(
			'Showing 12 of 60 tasks, sorted by Slack, ascending.'
		);
		expect(announcement(60, 60, 'Task', true)).toBe(
			'Showing 60 of 60 tasks, sorted by Task, descending.'
		);
	});
});

describe('COLUMNS', () => {
	it('lists the twelve columns in table order', () => {
		expect(COLUMNS.map((column) => column.label)).toEqual([
			'Task',
			'Name',
			'Workstream',
			'Owner',
			'Status',
			'Optimistic',
			'Likely',
			'Pessimistic',
			'Earliest start',
			'Earliest finish',
			'Slack',
			'Critical path'
		]);
	});
});
