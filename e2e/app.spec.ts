import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { commas, countText, differenceText, ranked } from '../src/lib/core/counts.ts';
import { programForecast } from '../src/lib/core/forecast.ts';
import { generate } from '../src/lib/core/generator.ts';
import {
	NAIVE_EXPECTED,
	NAIVE_READING,
	meaning,
	percentileCell,
	type Results
} from '../src/lib/core/grading.ts';

let failedResponses: string[];
let consoleErrors: string[];
let offOriginRequests: string[];

test.beforeEach(({ page, baseURL }) => {
	const origin = new URL(baseURL ?? '').origin + '/';
	failedResponses = [];
	consoleErrors = [];
	offOriginRequests = [];
	page.on('response', (response) => {
		if (response.status() >= 400) failedResponses.push(`${response.status()} ${response.url()}`);
	});
	page.on('console', (message) => {
		if (message.type() === 'error') consoleErrors.push(message.text());
	});
	page.on('request', (request) => {
		if (!request.url().startsWith(origin)) offOriginRequests.push(request.url());
	});
});

test.afterEach(() => {
	expect(failedResponses).toEqual([]);
	expect(consoleErrors).toEqual([]);
	expect(offOriginRequests).toEqual([]);
});

// Body rows of the table whose caption starts with the given text, as lists of cell texts.
async function rows(page: Page, caption: string): Promise<string[][]> {
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: caption }) });
	return table
		.locator('tbody tr')
		.evaluateAll((trs) =>
			trs.map((tr) => [...tr.children].map((cell) => (cell.textContent ?? '').trim()))
		);
}

const WORKSTREAMS = [
	'Sync service',
	'Web and mobile clients',
	'Data migration',
	'Security and privacy',
	'Launch readiness'
];

test('loads under the base path with the invented-data notice', async ({ page }) => {
	await page.goto('./');
	expect(new URL(page.url()).pathname).toBe('/programboard/');
	await expect(page.locator('h1')).toHaveText('Program plan');
	await expect(page.getByText('All names and data on this page are invented.')).toBeVisible();
	await expect(page.getByText('Lantern shared workspaces launch')).toBeVisible();
});

test('every task is listed with workstream, owner, status and estimates', async ({ page }) => {
	await page.goto('./');
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: 'Tasks' }) });
	await expect(table.locator('caption')).toHaveText(/^Tasks/);
	await expect(table.locator('thead th')).toHaveCount(12);
	expect((await table.locator('thead th').allTextContents()).slice(0, 8).map((text) => text.trim())).toEqual([
		'Task',
		'Name',
		'Workstream',
		'Owner',
		'Status',
		'Optimistic',
		'Likely',
		'Pessimistic'
	]);
	const body = await rows(page, 'Tasks');
	expect(body).toHaveLength(60);
	expect(body.map((row) => row[0])).toEqual(
		Array.from({ length: 60 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`)
	);
	for (const name of WORKSTREAMS) {
		expect(body.filter((row) => row[2] === name)).toHaveLength(12);
	}
	for (const row of body) {
		expect(row).toHaveLength(12);
		expect(row[3]).toMatch(/^[A-Z][a-z]+ [A-Z]\.$/);
		expect(['done', 'in progress', 'not started']).toContain(row[4]);
		for (const estimate of row.slice(5, 8)) expect(estimate).toMatch(/^\d+$/);
		expect(Number(row[5])).toBeLessThanOrEqual(Number(row[6]));
		expect(Number(row[6])).toBeLessThan(Number(row[7]));
		for (const cell of row) expect(cell).not.toMatch(/NaN|undefined|null/);
	}
});

test('the plan is the same after a reload', async ({ page }) => {
	await page.goto('./');
	const before = await rows(page, 'Tasks');
	expect(before).toHaveLength(60);
	await page.reload();
	expect(await rows(page, 'Tasks')).toEqual(before);
});

test('the plan is shown to pass validation', async ({ page }) => {
	await page.goto('./');
	await expect(page.getByText('60 tasks in 5 workstreams')).toBeVisible();
	await expect(
		page.getByText(
			'This plan passed validation: no dependency cycle, no task without an owner, and every task leads to the finish task T60.'
		)
	).toBeVisible();
});

async function ready(page: Page) {
	await page.goto('./');
	await page.locator('form[data-ready]').waitFor();
}

// Presses Tab until the target has focus.
async function tabTo(page: Page, target: Locator) {
	for (let presses = 0; presses < 60; presses++) {
		await page.keyboard.press('Tab');
		if (await target.evaluate((element) => element === document.activeElement)) return;
	}
	throw new Error('Tab did not reach the target in 60 presses.');
}

const focusOutlineStyle = (page: Page) =>
	page.evaluate(() => getComputedStyle(document.activeElement ?? document.body).outlineStyle);

const criticalIds = (body: string[][], column: number) =>
	body.filter((row) => row[column] === 'Yes').map((row) => row[0]);

test('every task has earliest start, earliest finish and slack', async ({ page }) => {
	await page.goto('./');
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: 'Tasks' }) });
	expect(
		(await table.locator('thead th').allTextContents()).slice(8).map((text) => text.trim())
	).toEqual(['Earliest start', 'Earliest finish', 'Slack', 'Critical path']);
	const body = await rows(page, 'Tasks');
	expect(body).toHaveLength(60);
	for (const row of body) {
		expect(Number(row[9]) - Number(row[8])).toBe(Number(row[6]));
		expect(row[10]).toMatch(/^\d+$/);
		expect(row[11]).toBe(row[10] === '0' ? 'Yes' : 'No');
	}
	expect(criticalIds(body, 11).length).toBeGreaterThan(0);
	const sentence = page.getByText(
		/Using the likely estimates, the plan takes \d+ working days from the start\./
	);
	await expect(sentence).toBeVisible();
	const days = Number(/takes (\d+) working days/.exec((await sentence.textContent()) ?? '')?.[1]);
	const finishes = body.map((row) => Number(row[9]));
	expect(finishes.reduce((largest, value) => (value > largest ? value : largest), 0)).toBe(days);
});

test('the critical path is named in words', async ({ page }) => {
	await page.goto('./');
	const text = (await page.locator('#critical-path').textContent()) ?? '';
	expect(text).toContain('have no slack and form the critical path:');
	expect(text.split(':')[1].match(/T\d+/g)).toEqual(criticalIds(await rows(page, 'Tasks'), 11));
});

test('the table sorts from the keyboard', async ({ page }) => {
	await ready(page);
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: 'Tasks' }) });
	const header = table.locator('thead th').filter({ hasText: /^\s*Slack\s*$/ });
	const status = page.getByRole('status');
	const slacks = async () => (await rows(page, 'Tasks')).map((row) => Number(row[10]));

	await tabTo(page, table.getByRole('button', { name: 'Slack', exact: true }));
	expect(await focusOutlineStyle(page)).not.toBe('none');

	await page.keyboard.press('Enter');
	await expect(header).toHaveAttribute('aria-sort', 'ascending');
	await expect(status).toHaveText('Showing 60 of 60 tasks, sorted by Slack, ascending.');
	const ascending = await slacks();
	expect(ascending).toHaveLength(60);
	expect(ascending).toEqual([...ascending].sort((a, b) => a - b));

	await page.keyboard.press('Enter');
	await expect(header).toHaveAttribute('aria-sort', 'descending');
	await expect(status).toHaveText(/descending\.$/);
	const descending = await slacks();
	expect(descending).toHaveLength(60);
	expect(descending).toEqual([...descending].sort((a, b) => b - a));
	await expect(status).toHaveCount(1);
	await expect(table.locator('thead th[aria-sort]')).toHaveCount(1);
});

test('the table filters from the keyboard', async ({ page }) => {
	await ready(page);
	const status = page.getByRole('status');

	await tabTo(page, page.getByLabel('Workstream', { exact: true }));
	await page.keyboard.press('ArrowDown');
	await expect(status).toHaveText('Showing 12 of 60 tasks, sorted by Task, ascending.');
	const filtered = await rows(page, 'Tasks');
	expect(filtered).toHaveLength(12);
	for (const row of filtered) expect(row[2]).toBe('Sync service');

	await tabTo(page, page.getByLabel('Only tasks on the critical path'));
	await page.keyboard.press('Space');
	await expect(status).not.toHaveText(/^$|^Showing 12 of 60 tasks, sorted by Task/);
	const remaining = await rows(page, 'Tasks');
	for (const row of remaining) {
		expect(row[2]).toBe('Sync service');
		expect(row[11]).toBe('Yes');
	}
	await expect(status).toHaveText(new RegExp(`^Showing ${remaining.length} of 60 tasks`));
});

async function openDependencies(page: Page) {
	await ready(page);
	await page
		.getByRole('navigation', { name: 'Pages' })
		.getByRole('link', { name: 'Dependencies', exact: true })
		.click();
	await expect(page.locator('h1')).toHaveText('Dependencies');
}

test('the dependencies page shows the diagram and the same links as text', async ({ page }) => {
	await openDependencies(page);
	expect(new URL(page.url()).pathname).toBe('/programboard/dependencies');
	await expect(page.getByText('All names and data on this page are invented.')).toBeVisible();

	const diagram = page.locator('svg[role="img"]');
	await expect(diagram.locator('g[data-task]')).toHaveCount(60);
	const table = page
		.locator('table')
		.filter({ has: page.locator('caption', { hasText: 'Dependencies as text' }) });
	await expect(table.locator('thead th')).toHaveText([
		'Task',
		'Name',
		'Depends on',
		'Needed by',
		'Critical path'
	]);
	const body = await rows(page, 'Dependencies as text');
	expect(body).toHaveLength(60);
	expect(body[0][0]).toBe('T01');
	expect(body[0][2]).toBe('None');
	expect(body[59][0]).toBe('T60');
	expect(body[59][3]).toBe('None');

	const list = (cell: string) => (cell === 'None' ? [] : cell.split(', '));
	const neededBy = new Map(body.map((row) => [row[0], list(row[3])]));
	let links = 0;
	for (const row of body) {
		for (const dep of list(row[2])) {
			links++;
			expect(neededBy.get(dep), `${dep} is needed by ${row[0]}`).toContain(row[0]);
		}
	}
	expect([...neededBy.values()].reduce((sum, ids) => sum + ids.length, 0)).toBe(links);
	await expect(diagram.locator('line[data-link]')).toHaveCount(links);
	expect(
		await diagram
			.locator('g[data-critical]')
			.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-task')))
	).toEqual(criticalIds(body, 4));

	await page.goto('./dependencies');
	await expect(page.locator('h1')).toHaveText('Dependencies');
	expect(await rows(page, 'Dependencies as text')).toEqual(body);
});

test('the critical path is marked by more than colour', async ({ page }) => {
	await page.goto('./dependencies');
	const style = (selector: string, property: string) =>
		page
			.locator(selector)
			.first()
			.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

	const thick = parseFloat(await style('g[data-critical] rect', 'stroke-width'));
	const thin = parseFloat(await style('g[data-task]:not([data-critical]) rect', 'stroke-width'));
	expect(thick).toBeGreaterThan(thin);
	expect(await style('line[data-link]:not([data-critical])', 'stroke-dasharray')).not.toBe('none');
	expect(await style('line[data-critical]', 'stroke-dasharray')).toBe('none');
	await expect(page.getByText('thick solid line')).toBeVisible();
});

test('the diagram scrolls inside its own region and can be reached from the keyboard', async ({
	page
}) => {
	await page.setViewportSize({ width: 320, height: 640 });
	await openDependencies(page);
	const widths = await page.evaluate(() => [
		document.documentElement.scrollWidth,
		document.documentElement.clientWidth
	]);
	expect(widths[0]).toBeLessThanOrEqual(widths[1]);

	const region = page.getByRole('region', { name: 'Dependency diagram' });
	expect(
		await region.evaluate((element) => element.scrollWidth > element.clientWidth)
	).toBe(true);
	await tabTo(page, region);
	expect(await focusOutlineStyle(page)).not.toBe('none');
});

const PLAN = generate();
const FORECAST = programForecast(PLAN.tasks);
const RUNS = commas(FORECAST.trials);
const FORECAST_ROWS = ranked(FORECAST.criticality).map(({ id, count }) => {
	const task = PLAN.tasks.find((candidate) => candidate.id === id);
	const workstream = PLAN.workstreams.find((candidate) => candidate.id === task?.workstream);
	return [id, task?.name ?? '', workstream?.name ?? '', countText(count, FORECAST.trials)];
});
const CAPTION = 'Tasks most often on the critical path';

test('the forecast page is linked from every page', async ({ page }) => {
	for (const path of ['./', './dependencies']) {
		await page.goto(path);
		const links = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
		await expect(links).toHaveText(['Plan', 'Dependencies', 'Forecast', 'Calibration']);
		await links.filter({ hasText: 'Forecast' }).click();
		await expect(page.locator('h1')).toHaveText('Forecast');
		expect(new URL(page.url()).pathname).toBe('/programboard/forecast');
		await expect(page.getByText('All names and data on this page are invented.')).toBeVisible();
	}
});

test('the forecast gives both percentiles beside the naive date', async ({ page }) => {
	await page.goto('./forecast');
	await expect(page).toHaveTitle('Forecast');
	await expect(page.getByTestId('forecast-p50')).toHaveText(
		`Half of the ${RUNS} runs finish within ${FORECAST.p50} working days from the start: ${differenceText(FORECAST.p50, FORECAST.naive)}.`
	);
	await expect(page.getByTestId('forecast-p80')).toHaveText(
		`8 in 10 of the ${RUNS} runs finish within ${FORECAST.p80} working days from the start: ${differenceText(FORECAST.p80, FORECAST.naive)}.`
	);
	await expect(page.getByTestId('forecast-naive')).toHaveText(
		`The naive date is ${FORECAST.naive} working days from the start: the longest path through the plan when every task takes exactly its likely estimate.`
	);
});

test('the forecast says how it is made', async ({ page }) => {
	await page.goto('./forecast');
	await expect(page.getByTestId('forecast-method')).toHaveText(
		'Each run draws a duration in whole working days for every task that is not done, between its optimistic and its pessimistic estimate and most often its likely one, then takes the longest path through the plan. A task that is done counts at its likely estimate, because the plan records no other duration for it. A task in progress is drawn in full. Tasks are drawn independently of each other. The runs come from a seeded sequence, so these numbers are the same on every machine.'
	);
});

test('the tasks most often on the critical path are counted over the runs', async ({ page }) => {
	await page.goto('./forecast');
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: CAPTION }) });
	await expect(table.locator('thead th')).toHaveText([
		'Task',
		'Name',
		'Workstream',
		'Runs on the critical path'
	]);
	expect(FORECAST_ROWS.length).toBeGreaterThan(0);
	expect(await rows(page, CAPTION)).toEqual(FORECAST_ROWS);
	await expect(table.locator('tbody tr > th[scope="row"]:first-child')).toHaveCount(
		FORECAST_ROWS.length
	);
	const never = PLAN.tasks.length - FORECAST_ROWS.length;
	await expect(page.getByTestId('forecast-never')).toHaveText(
		`${never} of ${PLAN.tasks.length} tasks were on the critical path in no run.`
	);
});

test('the forecast is the same after a reload', async ({ page }) => {
	await page.goto('./forecast');
	const read = async () => [
		await page.getByTestId('forecast-p50').textContent(),
		await page.getByTestId('forecast-p80').textContent(),
		await page.getByTestId('forecast-naive').textContent(),
		await rows(page, CAPTION)
	];
	const before = await read();
	expect(before[3]).toEqual(FORECAST_ROWS);
	await page.reload();
	expect(await read()).toEqual(before);
});

// The committed results: the pages are held to this file, and a unit test holds it to the code.
function results(): Results {
	return JSON.parse(readFileSync('src/lib/data/results.json', 'utf8')) as Results;
}
const COUNTS = 'How often the actual duration was at or under the forecast';

test('the calibration page is linked from every page', async ({ page }) => {
	for (const path of ['./', './dependencies', './forecast']) {
		await page.goto(path);
		const links = page.getByRole('navigation', { name: 'Pages' }).getByRole('link');
		await expect(links).toHaveText(['Plan', 'Dependencies', 'Forecast', 'Calibration']);
		await links.filter({ hasText: 'Calibration' }).click();
		await expect(page.locator('h1')).toHaveText('Calibration');
		expect(new URL(page.url()).pathname).toBe('/programboard/calibration');
		await expect(page.getByText('All names and data on this page are invented.')).toBeVisible();
	}
});

test('the simulation is stated', async ({ page }) => {
	const { design, program } = results();
	await page.goto('./calibration');
	await expect(page).toHaveTitle('Calibration');
	const fewer = `The forecast page uses ${commas(program.trials)} runs; fewer were used here to keep the check fast.`;
	const stated = `${commas(design.programs)} simulated programs of ${design.workstreams * design.tasksPerWorkstream} tasks in ${design.workstreams} workstreams, built by the same rules as the bundled program on a separate seeded sequence. Each was forecast from its plan alone, by the same method as the forecast page, with ${commas(design.trials)} runs. The bundled program is not one of them.`;
	await expect(page.getByTestId('design')).toHaveText(
		design.trials < program.trials ? `${stated} ${fewer}` : stated
	);
	await expect(page.getByTestId('truth')).toHaveText(
		`The actual durations include effects the estimates do not capture. All tasks of a workstream share one slip, from ${design.slipPercent}% shorter to ${design.slipPercent}% longer, so slips in a workstream move together. Every remaining task takes ${design.optimismPercent}% longer on average than its estimates say. And 1 remaining task in ${design.unplannedOneIn} hides unplanned work of 1 to ${design.unplannedMaxDays} working days. The forecast assumes none of this: it draws every task on its own from its three estimates.`
	);
});

test('calibration counts equal the committed results file', async ({ page }) => {
	const { calibration } = results();
	await page.goto('./calibration');
	const table = page.locator('table').filter({ has: page.locator('caption', { hasText: COUNTS }) });
	await expect(table.locator('thead th')).toHaveText([
		'Forecast',
		'Programs at or under it',
		'Expected of a correct forecast',
		'Reading'
	]);
	const p50 = percentileCell(calibration.atOrUnderP50, calibration.of, 50);
	const p80 = percentileCell(calibration.atOrUnderP80, calibration.of, 80);
	expect(await rows(page, COUNTS)).toEqual([
		['50th percentile', p50.count, p50.expected, p50.reading],
		['80th percentile', p80.count, p80.expected, p80.reading],
		[
			'Naive date',
			countText(calibration.atOrUnderNaive, calibration.of),
			NAIVE_EXPECTED,
			NAIVE_READING
		]
	]);
	await expect(table.locator('tbody tr > th[scope="row"]:first-child')).toHaveCount(3);
});

test('what the counts mean and where they come from', async ({ page }) => {
	const { calibration } = results();
	await page.goto('./calibration');
	await expect(page.getByTestId('meaning')).toHaveText(meaning(calibration).join(' '));
	const reading = page.getByTestId('reading');
	await expect(reading).toContainText('at or under');
	await expect(reading).toContainText('whole days');
	await expect(reading).toContainText('two standard errors');
	await expect(page.getByTestId('source')).toHaveText(
		'These numbers are read from a results file committed with the code. A test reruns the forecast and the whole simulation and fails when the file differs. This page does not rerun it. The method and the simulation were fixed before the first run, and nothing was changed after it.'
	);
});

test('the forecast page equals the committed results file', async ({ page }) => {
	const { program } = results();
	const runs = commas(program.trials);
	await page.goto('./forecast');
	await expect(page.getByTestId('forecast-p50')).toHaveText(
		`Half of the ${runs} runs finish within ${program.p50} working days from the start: ${differenceText(program.p50, program.naive)}.`
	);
	await expect(page.getByTestId('forecast-p80')).toHaveText(
		`8 in 10 of the ${runs} runs finish within ${program.p80} working days from the start: ${differenceText(program.p80, program.naive)}.`
	);
	await expect(page.getByTestId('forecast-naive')).toHaveText(
		`The naive date is ${program.naive} working days from the start: the longest path through the plan when every task takes exactly its likely estimate.`
	);
	expect(await rows(page, CAPTION)).toEqual(
		ranked(program.criticality).map(({ id, count }) => {
			const task = PLAN.tasks.find((candidate) => candidate.id === id);
			const workstream = PLAN.workstreams.find((candidate) => candidate.id === task?.workstream);
			return [id, task?.name ?? '', workstream?.name ?? '', countText(count, program.trials)];
		})
	);
});
