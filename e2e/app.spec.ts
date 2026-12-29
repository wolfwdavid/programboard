import { expect, test, type Page } from '@playwright/test';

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
	await expect(table.locator('thead th')).toHaveText([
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
		expect(row).toHaveLength(8);
		expect(row[3]).toMatch(/^[A-Z][a-z]+ [A-Z]\.$/);
		expect(['done', 'in progress', 'not started']).toContain(row[4]);
		for (const estimate of row.slice(5)) expect(estimate).toMatch(/^\d+$/);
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
