import { readFileSync, writeFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import { TRIALS, programForecast } from './forecast.ts';
import type { Results } from './grading.ts';
import { DESIGN, calibrate } from './simulation.ts';

const file = fileURLToPath(new URL('../data/results.json', import.meta.url));
const committed = () => JSON.parse(readFileSync(file, 'utf8')) as Results;

// No expected count is written in this file: only that the committed numbers are what the
// code gives, and that they agree with each other.
describe('committed results file', () => {
	let fresh: Results;
	beforeAll(() => {
		fresh = { design: DESIGN, program: programForecast(PROGRAM.tasks), calibration: calibrate() };
	}, 120000);

	it('equals a fresh run of the forecast and the whole simulation', () => {
		// Regenerate with UPDATE_RESULTS=1 pnpm test. The file is never edited by hand.
		if (process.env.UPDATE_RESULTS) {
			writeFileSync(file, JSON.stringify(fresh, null, '\t') + '\n');
		}
		expect(fresh).toEqual(committed());
	});

	it('has the design, the program forecast and the calibration counts', () => {
		const { design, program, calibration } = committed();
		expect(design).toEqual(DESIGN);
		expect(program.trials).toBe(TRIALS);
		expect(Object.keys(program.criticality)).toEqual(PROGRAM.tasks.map((task) => task.id));
		expect(Object.keys(program.criticality)).toHaveLength(60);
		expect(calibration.of).toBe(design.programs);
	});

	it('is consistent with itself', () => {
		const { program, calibration } = committed();
		const whole = (value: number, of: number) => {
			expect(Number.isInteger(value)).toBe(true);
			expect(value).toBeGreaterThanOrEqual(0);
			expect(value).toBeLessThanOrEqual(of);
		};
		whole(calibration.atOrUnderP50, calibration.of);
		whole(calibration.atOrUnderP80, calibration.of);
		whole(calibration.atOrUnderNaive, calibration.of);
		for (const runs of Object.values(program.criticality)) whole(runs, program.trials);
		expect(readFileSync(file, 'utf8')).not.toMatch(/null|NaN|\./);
	});
});
