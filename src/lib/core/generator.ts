// The one invented program of this project. It is fixed: a later phase measures a forecast on
// it, and the program is not changed once those numbers are known. Every value comes from one
// seeded sequence, so the draw order below is part of the data.
import { MITIGATIONS, type Program, type Status } from './schemas.ts';

export const SEED = 20261228;

// Park-Miller. The product stays below 2 to the 53rd, so it is exact in a double.
export function lehmer(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s * 48271) % 2147483647;
		return s;
	};
}

export const WORKSTREAMS = [
	{
		id: 'sync',
		name: 'Sync service',
		owners: ['Mara K.', 'Tobin R.', 'Elsie W.'],
		tasks: [
			'Write sync protocol spec',
			'Build change-log store',
			'Build conflict resolver',
			'Add offline queue',
			'Build presence service',
			'Add rate limiting',
			'Run load test at twice peak',
			'Fix load-test findings',
			'Set up regional failover',
			'Run failover drill',
			'Write on-call runbook',
			'Sync service go or no-go review'
		]
	},
	{
		id: 'clients',
		name: 'Web and mobile clients',
		owners: ['Idris N.', 'Corin A.', 'Yuki S.'],
		tasks: [
			'Design shared-workspace screens',
			'Build workspace switcher',
			'Build sharing dialog',
			'Integrate sync client on web',
			'Integrate sync client on mobile',
			'Build offline banner and retry',
			'Accessibility pass on new screens',
			'Localise new strings',
			'Internal beta build',
			'Fix beta feedback',
			'Submit to app stores',
			'Client release candidate sign-off'
		]
	},
	{
		id: 'migration',
		name: 'Data migration',
		owners: ['Petra L.', 'Anselm D.', 'Noor H.'],
		tasks: [
			'Inventory legacy note formats',
			'Write migration tool',
			'Dry run on sample accounts',
			'Build rollback path',
			'Build verification report',
			'Migrate internal accounts',
			'Migrate pilot cohort 1',
			'Review pilot cohort 1 results',
			'Migrate pilot cohort 2',
			'Tune migration throughput',
			'Schedule full migration windows',
			'Migration readiness sign-off'
		]
	},
	{
		id: 'trust',
		name: 'Security and privacy',
		owners: ['Joss T.', 'Leena V.', 'Bram O.'],
		tasks: [
			'Write data-flow diagram',
			'Threat model for sharing',
			'Define permission model',
			'Implement permission checks',
			'Privacy impact assessment',
			'External penetration test',
			'Fix penetration-test findings',
			'Audit log for sharing events',
			'Update data-retention policy',
			'Legal review of terms',
			'Assemble compliance evidence',
			'Security and privacy sign-off'
		]
	},
	{
		id: 'launch',
		name: 'Launch readiness',
		owners: ['Odile F.', 'Rafe M.', 'Sunniva B.'],
		tasks: [
			'Draft launch plan and success metrics',
			'Define support playbook',
			'Train support team',
			'Write help-centre articles',
			'Set up status page and alerts',
			'Decide pricing and packaging',
			'Draft customer announcement',
			'Set up launch dashboard',
			'Run launch rehearsal',
			'Roll out to 5% of accounts',
			'Roll out to 50% of accounts',
			'Launch to all accounts'
		]
	}
] as const;

// Workstream index, title.
const RISKS: readonly (readonly [number, string])[] = [
	[0, 'Sync conflicts lose edits on a poor connection'],
	[0, 'Change log cannot hold twice the peak load'],
	[0, 'Regional failover takes longer than the recovery target'],
	[1, 'Store review delays the mobile release'],
	[1, 'Offline mode drains the battery on older phones'],
	[2, 'Legacy notes in unknown formats fail to migrate'],
	[2, 'Full migration does not fit the planned windows'],
	[2, 'Rollback path is not tested before pilot cohort 2'],
	[3, 'Penetration test finds a flaw in sharing permissions'],
	[3, 'Legal review of the terms runs past the launch'],
	[4, 'Support team is not trained before the staged rollout'],
	[4, 'Pricing decision slips and holds up the announcement']
];

// Name, unit, higher is better, value at the start of the program, target.
const METRICS: readonly (readonly [string, string, boolean, number, number])[] = [
	['Sign-up completion', 'percent', true, 62, 80],
	['Median page load', 'ms', false, 1800, 900],
	['Crash-free sessions', 'per 1000 sessions', true, 962, 995],
	['Support tickets', 'per 1000 accounts', false, 48, 20],
	['Pilot accounts passing verification', 'percent', true, 88, 99],
	['Weekly active shared workspaces', 'workspaces', true, 120, 500]
];

const TASKS = 60;
const taskId = (i: number) => (i < 9 ? `T0${i + 1}` : `T${i + 1}`);

// A task is not started until every dependency is done; otherwise its position in the
// workstream is compared with how far that workstream has got.
function statuses(deps: readonly (readonly number[])[], front: readonly number[]): Status[] {
	const result: Status[] = [];
	for (let i = 0; i < TASKS; i++) {
		const p = Math.floor(i / 5);
		const f = front[i % 5];
		const blocked = deps[i].some((dep) => result[dep] !== 'done');
		result.push(blocked || p > f ? 'not started' : p < f ? 'done' : 'in progress');
	}
	return result;
}

export function generate(): Program {
	const next = lehmer(SEED);
	const pick = (n: number) => next() % n;

	// Step A: 9 draws per task, every draw made even when its value is not used.
	const drawn = [];
	const deps: number[][] = [];
	for (let i = 0; i < TASKS; i++) {
		const w = i % 5;
		const p = Math.floor(i / 5);
		const owner = WORKSTREAMS[w].owners[pick(3)];
		const likely = 2 + pick(9);
		const optimistic = likely - pick(Math.floor(likely / 2) + 1);
		const pessimistic = likely + 1 + pick(likely + 1);
		const a = pick(4);
		const c = pick(3);
		const o = pick(4);
		const q = pick(3);
		const b = pick(4);
		drawn.push({ owner, optimistic, likely, pessimistic, launchBlocking: b === 0 || i === 59 });

		const own: number[] = [];
		if (p > 0) {
			own.push(a === 0 && p >= 2 ? i - 10 : i - 5);
			if (c === 0) {
				const position = p - 1 - q;
				own.push((position < 0 ? 0 : position) * 5 + ((w + 1 + o) % 5));
			}
		}
		if (i === 59) own.push(55, 56, 57, 58);
		deps.push(own);
	}

	// Step B: a task nothing depends on is needed by the next task of its workstream.
	for (let i = 0; i < 55; i++) {
		if (!deps.some((list) => list.includes(i))) deps[i + 5].push(i);
	}
	const sorted = deps.map((list) =>
		list.filter((dep, at) => list.indexOf(dep) === at).sort((x, y) => x - y)
	);

	// Step C: how far each workstream has got, now and one period ago.
	const front: number[] = [];
	const previousFront: number[] = [];
	for (let w = 0; w < 5; w++) {
		front.push(3 + pick(5));
		previousFront.push(front[w] - 1 - pick(2));
	}
	const now = statuses(sorted, front);
	const before = statuses(sorted, previousFront);

	// Step D: 5 draws per risk.
	const risks = RISKS.map(([w, title], r) => {
		const likelihood = 1 + pick(5);
		const impact = 1 + pick(5);
		const u = pick(6);
		const v = pick(3);
		const m = pick(3);
		return {
			id: r < 9 ? `R0${r + 1}` : `R${r + 1}`,
			title,
			workstream: WORKSTREAMS[w].id,
			likelihood,
			impact,
			owner: u === 0 ? null : WORKSTREAMS[w].owners[v],
			mitigation: MITIGATIONS[m]
		};
	});

	// Step E: 2 draws per metric, as percentages of the way from the start value to the target.
	const metricValue: Record<string, number> = {};
	const metrics = METRICS.map(([name, unit, higherIsBetter, start, target], n) => {
		const pc = 30 + pick(81);
		const pp = 20 + pick(81);
		const id = `M${n + 1}`;
		metricValue[id] = start + Math.floor(((target - start) * pp) / 100);
		return {
			id,
			name,
			unit,
			higherIsBetter,
			// The last metric was not measured before the program.
			baseline: n === 5 ? null : start,
			target,
			current: start + Math.floor(((target - start) * pc) / 100)
		};
	});

	const taskStatus: Record<string, Status> = {};
	for (let i = 0; i < TASKS; i++) taskStatus[taskId(i)] = before[i];

	return {
		name: 'Lantern shared workspaces launch',
		workstreams: WORKSTREAMS.map(({ id, name }) => ({ id, name })),
		tasks: drawn.map((task, i) => ({
			id: taskId(i),
			name: WORKSTREAMS[i % 5].tasks[Math.floor(i / 5)],
			workstream: WORKSTREAMS[i % 5].id,
			owner: task.owner,
			status: now[i],
			launchBlocking: task.launchBlocking,
			optimistic: task.optimistic,
			likely: task.likely,
			pessimistic: task.pessimistic,
			dependsOn: sorted[i].map(taskId)
		})),
		finishId: taskId(TASKS - 1),
		risks,
		metrics,
		previous: { taskStatus, metricValue }
	};
}
