import { fileURLToPath } from 'node:url';
import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

// Lints a short probe as if it were the named file, with the project's own config.
const eslint = new ESLint({ cwd: fileURLToPath(new URL('../../../', import.meta.url)) });

async function banned(source: string, filePath: string, ruleId: string): Promise<boolean> {
	const [result] = await eslint.lintText(source + '\n', { filePath });
	return result.messages.some((message) => message.ruleId === ruleId && message.severity === 2);
}

const IMPORTS = 'no-restricted-imports';
const SIMULATION = "import { calibrate } from '#lib/core/simulation.ts';";
const probe = { timeout: 30000 };

describe('only the calibration tests see the simulated programs', () => {
	for (const filePath of [
		'src/lib/core/forecast.ts',
		'src/lib/core/counts.ts',
		'src/lib/core/grading.ts',
		'src/lib/core/schedule.ts',
		'src/lib/core/plan.ts',
		'src/lib/core/generator.ts',
		'src/lib/core/probe.ts',
		'src/lib/data/probe.ts',
		'src/routes/probe.ts',
		'src/routes/forecast/probe.ts',
		'src/routes/calibration/probe.ts',
		'src/lib/ui/probe.ts',
		'e2e/probe.ts'
	]) {
		it(`${filePath} may not import the simulation`, probe, async () => {
			expect(await banned(SIMULATION, filePath, IMPORTS)).toBe(true);
		});
	}

	it('a relative spelling is caught too', probe, async () => {
		expect(
			await banned("import { calibrate } from './simulation.ts';", 'src/lib/core/forecast.ts', IMPORTS)
		).toBe(true);
	});

	it('a type-only import is caught too', probe, async () => {
		expect(
			await banned(
				"import type { calibrate } from '#lib/core/simulation.ts';",
				'src/routes/calibration/probe.ts',
				IMPORTS
			)
		).toBe(true);
	});

	for (const filePath of ['src/lib/core/simulation.test.ts', 'src/lib/core/results.test.ts']) {
		it(`${filePath} may import the simulation`, probe, async () => {
			expect(await banned(SIMULATION, filePath, IMPORTS)).toBe(false);
		});
	}
});

describe('the earlier bans still hold', () => {
	const cases: [string, string, string][] = [
		['Math.random();', 'src/lib/core/simulation.ts', 'no-restricted-properties'],
		['Math.random();', 'src/lib/core/forecast.ts', 'no-restricted-properties'],
		['Date.now();', 'src/lib/core/simulation.ts', 'no-restricted-properties'],
		['Date.now();', 'src/lib/core/forecast.ts', 'no-restricted-properties'],
		['Math.log(2);', 'src/lib/core/forecast.ts', 'no-restricted-properties'],
		['export const x = 2 ** 3;', 'src/lib/core/simulation.ts', 'no-restricted-syntax'],
		['export const x = new Date();', 'src/lib/core/simulation.ts', 'no-restricted-syntax'],
		[
			'export const f = (x: number) => x.toLocaleString();',
			'src/lib/core/simulation.ts',
			'no-restricted-syntax'
		],
		["import { page } from '$app/state';", 'src/lib/core/simulation.ts', IMPORTS],
		["import { page } from '$app/state';", 'src/lib/core/simulation.test.ts', IMPORTS],
		["import { page } from '$app/state';", 'src/lib/core/results.test.ts', IMPORTS],
		["import { page } from '$app/state';", 'src/lib/core/generator.ts', IMPORTS],
		["localStorage.getItem('x');", 'src/routes/calibration/probe.ts', 'no-restricted-globals'],
		['console.log(1);', 'src/lib/core/simulation.ts', 'no-console']
	];
	for (const [source, filePath, ruleId] of cases) {
		it(`${source} is a ${ruleId} error in ${filePath}`, probe, async () => {
			expect(await banned(source, filePath, ruleId)).toBe(true);
		});
	}

	it('a harmless line is flagged by none of these rules', probe, async () => {
		for (const ruleId of [
			IMPORTS,
			'no-restricted-properties',
			'no-restricted-syntax',
			'no-restricted-globals',
			'no-console'
		]) {
			expect(await banned('export const x = 2 * 3;', 'src/lib/core/simulation.ts', ruleId)).toBe(
				false
			);
		}
	});
});
