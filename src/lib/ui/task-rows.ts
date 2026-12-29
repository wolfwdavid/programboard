export type TaskRow = {
	id: string;
	name: string;
	workstream: string;
	owner: string;
	status: string;
	optimistic: number;
	likely: number;
	pessimistic: number;
	earliestStart: number;
	earliestFinish: number;
	slack: number;
	critical: boolean;
};

export const COLUMNS: readonly { key: keyof TaskRow; label: string }[] = [
	{ key: 'id', label: 'Task' },
	{ key: 'name', label: 'Name' },
	{ key: 'workstream', label: 'Workstream' },
	{ key: 'owner', label: 'Owner' },
	{ key: 'status', label: 'Status' },
	{ key: 'optimistic', label: 'Optimistic' },
	{ key: 'likely', label: 'Likely' },
	{ key: 'pessimistic', label: 'Pessimistic' },
	{ key: 'earliestStart', label: 'Earliest start' },
	{ key: 'earliestFinish', label: 'Earliest finish' },
	{ key: 'slack', label: 'Slack' },
	{ key: 'critical', label: 'Critical path' }
];

// An empty workstream means all of them.
export type View = {
	workstream: string;
	criticalOnly: boolean;
	sortKey: keyof TaskRow;
	descending: boolean;
};

// Text compares by code unit, not by locale, so the order is the same on every machine.
export function visibleRows(rows: readonly TaskRow[], view: View): TaskRow[] {
	const direction = view.descending ? -1 : 1;
	return rows
		.filter(
			(row) =>
				(view.workstream === '' || row.workstream === view.workstream) &&
				(!view.criticalOnly || row.critical)
		)
		.sort((a, b) => {
			const x = a[view.sortKey];
			const y = b[view.sortKey];
			// Equal values return 0 either way, and the sort is stable: they stay in plan order.
			return x < y ? -direction : x > y ? direction : 0;
		});
}

export function announcement(
	shown: number,
	total: number,
	label: string,
	descending: boolean
): string {
	return `Showing ${shown} of ${total} tasks, sorted by ${label}, ${descending ? 'descending' : 'ascending'}.`;
}
