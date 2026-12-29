import { describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import { generate, lehmer, SEED, WORKSTREAMS } from './generator.ts';
import { MITIGATIONS, ProgramSchema, STATUSES, type Status } from './schemas.ts';

const program = generate();
const tasks = program.tasks;
const taskIds = Array.from({ length: 60 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
const index = (id: string) => taskIds.indexOf(id);
const workstreamOf = (i: number) => WORKSTREAMS[i % 5];
const OWNER = /^[A-Z][a-z]+ [A-Z]\.$/;
const RANK: Record<Status, number> = { 'not started': 0, 'in progress': 1, done: 2 };

const RISKS: [string, string, string][] = [
	['R01', 'sync', 'Sync conflicts lose edits on a poor connection'],
	['R02', 'sync', 'Change log cannot hold twice the peak load'],
	['R03', 'sync', 'Regional failover takes longer than the recovery target'],
	['R04', 'clients', 'Store review delays the mobile release'],
	['R05', 'clients', 'Offline mode drains the battery on older phones'],
	['R06', 'migration', 'Legacy notes in unknown formats fail to migrate'],
	['R07', 'migration', 'Full migration does not fit the planned windows'],
	['R08', 'migration', 'Rollback path is not tested before pilot cohort 2'],
	['R09', 'trust', 'Penetration test finds a flaw in sharing permissions'],
	['R10', 'trust', 'Legal review of the terms runs past the launch'],
	['R11', 'launch', 'Support team is not trained before the staged rollout'],
	['R12', 'launch', 'Pricing decision slips and holds up the announcement']
];

// id, name, unit, higherIsBetter, start, target
const METRICS: [string, string, string, boolean, number, number][] = [
	['M1', 'Sign-up completion', 'percent', true, 62, 80],
	['M2', 'Median page load', 'ms', false, 1800, 900],
	['M3', 'Crash-free sessions', 'per 1000 sessions', true, 962, 995],
	['M4', 'Support tickets', 'per 1000 accounts', false, 48, 20],
	['M5', 'Pilot accounts passing verification', 'percent', true, 88, 99],
	['M6', 'Weekly active shared workspaces', 'workspaces', true, 120, 500]
];

describe('random numbers', () => {
	it('matches the published Park-Miller value', () => {
		const next = lehmer(1);
		let value = 0;
		for (let n = 0; n < 10000; n++) value = next();
		expect(value).toBe(399268537);
	});

	it('uses the fixed seed', () => {
		expect(SEED).toBe(20261228);
	});
});

describe('the generated program', () => {
	it('is the same on every call, is schema-valid and is the bundled program', () => {
		expect(generate()).toEqual(program);
		expect(() => ProgramSchema.parse(program)).not.toThrow();
		expect(PROGRAM).toEqual(program);
	});

	it('has 60 tasks, 12 in each of 5 workstreams, ending in the finish task', () => {
		expect(tasks.map((task) => task.id)).toEqual(taskIds);
		expect(program.workstreams).toEqual(WORKSTREAMS.map(({ id, name }) => ({ id, name })));
		expect(program.workstreams).toHaveLength(5);
		tasks.forEach((task, i) => expect(task.workstream).toBe(workstreamOf(i).id));
		for (const { id } of WORKSTREAMS) {
			expect(tasks.filter((task) => task.workstream === id)).toHaveLength(12);
		}
		expect(program.finishId).toBe('T60');
		expect(new Set(tasks.map((task) => task.name)).size).toBe(60);
	});

	it('has dependencies that only point backwards, sorted and without duplicates', () => {
		tasks.forEach((task, i) => {
			const indexes = task.dependsOn.map(index);
			for (const dep of indexes) {
				expect(dep).toBeGreaterThanOrEqual(0);
				expect(dep).toBeLessThan(i);
			}
			expect(indexes).toEqual([...new Set(indexes)].sort((a, b) => a - b));
			if (i < 5) expect(task.dependsOn).toEqual([]);
			else expect(task.dependsOn.length).toBeGreaterThan(0);
		});
	});

	it('gives every task except the finish task a successor', () => {
		const needed = new Set(tasks.flatMap((task) => task.dependsOn));
		expect(taskIds.filter((id) => !needed.has(id))).toEqual(['T60']);
	});

	it('links the workstreams to each other', () => {
		const cross = tasks.flatMap((task, i) =>
			task.dependsOn.map(index).flatMap((dep) => (dep % 5 === i % 5 ? [] : [[dep % 5, i % 5]]))
		);
		expect(cross.length).toBeGreaterThanOrEqual(10);
		for (let w = 0; w < 5; w++) {
			expect(cross.some(([, to]) => to === w)).toBe(true);
			expect(cross.some(([from]) => from === w)).toBe(true);
		}
	});

	it('has whole-day estimates in order', () => {
		for (const task of tasks) {
			for (const value of [task.optimistic, task.likely, task.pessimistic]) {
				expect(Number.isInteger(value)).toBe(true);
			}
			expect(task.optimistic).toBeGreaterThanOrEqual(1);
			expect(task.optimistic).toBeLessThanOrEqual(task.likely);
			expect(task.likely).toBeLessThan(task.pessimistic);
			expect(task.likely).toBeGreaterThanOrEqual(2);
			expect(task.likely).toBeLessThanOrEqual(10);
			expect(task.pessimistic).toBeLessThanOrEqual(21);
		}
	});

	it("gives every task an owner from its workstream's three", () => {
		tasks.forEach((task, i) => {
			expect(workstreamOf(i).owners).toHaveLength(3);
			expect(workstreamOf(i).owners).toContain(task.owner);
			expect(task.owner).toMatch(OWNER);
		});
	});

	it('has statuses that respect the dependencies, now and in the previous period', () => {
		expect(Object.keys(program.previous.taskStatus)).toEqual(taskIds);
		const now = Object.fromEntries(tasks.map((task) => [task.id, task.status]));
		for (const statusOf of [now, program.previous.taskStatus]) {
			for (const task of tasks) {
				if (statusOf[task.id] === 'not started') continue;
				for (const dep of task.dependsOn) expect(statusOf[dep]).toBe('done');
			}
			for (const status of STATUSES) expect(Object.values(statusOf)).toContain(status);
		}
		for (const task of tasks) {
			expect(RANK[task.status]).toBeGreaterThanOrEqual(RANK[program.previous.taskStatus[task.id]]);
		}
		expect(tasks[59].launchBlocking).toBe(true);
	});

	it('has the 12 risks', () => {
		expect(program.risks.map((risk) => [risk.id, risk.workstream, risk.title])).toEqual(RISKS);
		for (const risk of program.risks) {
			expect(risk.likelihood).toBeGreaterThanOrEqual(1);
			expect(risk.likelihood).toBeLessThanOrEqual(5);
			expect(risk.impact).toBeGreaterThanOrEqual(1);
			expect(risk.impact).toBeLessThanOrEqual(5);
			const owners = WORKSTREAMS.find(({ id }) => id === risk.workstream)?.owners ?? [];
			if (risk.owner !== null) expect(owners).toContain(risk.owner);
			expect(MITIGATIONS).toContain(risk.mitigation);
		}
	});

	it('has the 6 success metrics', () => {
		expect(
			program.metrics.map((metric) => [
				metric.id,
				metric.name,
				metric.unit,
				metric.higherIsBetter,
				metric.target
			])
		).toEqual(METRICS.map(([id, name, unit, higher, , target]) => [id, name, unit, higher, target]));
		expect(program.metrics.map((metric) => metric.baseline)).toEqual([
			...METRICS.slice(0, 5).map((metric) => metric[4]),
			null
		]);
		expect(Object.keys(program.previous.metricValue)).toEqual(METRICS.map(([id]) => id));
		for (const value of Object.values(program.previous.metricValue)) {
			expect(Number.isInteger(value)).toBe(true);
		}
	});
});

// These literals freeze the program. They were recorded once, from the first run that passed
// every test above, and are never edited to make a later change pass.
describe('pins', () => {
	it('pins the first task, the finish task, the last risk and the last metric', () => {
		expect(tasks[0]).toEqual({"id":"T01","name":"Write sync protocol spec","workstream":"sync","owner":"Mara K.","status":"done","launchBlocking":false,"optimistic":4,"likely":5,"pessimistic":11,"dependsOn":[]});
		expect(tasks[59]).toEqual({"id":"T60","name":"Launch to all accounts","workstream":"launch","owner":"Sunniva B.","status":"not started","launchBlocking":true,"optimistic":4,"likely":6,"pessimistic":12,"dependsOn":["T50","T55","T56","T57","T58","T59"]});
		expect(program.risks[11]).toEqual({"id":"R12","title":"Pricing decision slips and holds up the announcement","workstream":"launch","likelihood":3,"impact":4,"owner":"Rafe M.","mitigation":"closed"});
		expect(program.metrics[5]).toEqual({"id":"M6","name":"Weekly active shared workspaces","unit":"workspaces","higherIsBetter":true,"baseline":null,"target":500,"current":507});
	});

	it('pins the previous-period snapshot', () => {
		expect(program.previous).toEqual({"taskStatus":{"T01":"done","T02":"done","T03":"done","T04":"done","T05":"done","T06":"done","T07":"in progress","T08":"done","T09":"done","T10":"done","T11":"done","T12":"not started","T13":"done","T14":"done","T15":"done","T16":"in progress","T17":"not started","T18":"done","T19":"done","T20":"done","T21":"not started","T22":"not started","T23":"done","T24":"in progress","T25":"done","T26":"not started","T27":"not started","T28":"in progress","T29":"not started","T30":"in progress","T31":"not started","T32":"not started","T33":"not started","T34":"not started","T35":"not started","T36":"not started","T37":"not started","T38":"not started","T39":"not started","T40":"not started","T41":"not started","T42":"not started","T43":"not started","T44":"not started","T45":"not started","T46":"not started","T47":"not started","T48":"not started","T49":"not started","T50":"not started","T51":"not started","T52":"not started","T53":"not started","T54":"not started","T55":"not started","T56":"not started","T57":"not started","T58":"not started","T59":"not started","T60":"not started"},"metricValue":{"M1":78,"M2":990,"M3":982,"M4":24,"M5":96,"M6":488}});
	});

	it('pins the whole program by fingerprint', () => {
		const json = JSON.stringify(program);
		let h = 0;
		for (let n = 0; n < json.length; n++) h = (h * 31 + json.charCodeAt(n)) % 2147483647;
		expect(h).toBe(32151485);
	});
});
