// The shape of the committed results and the texts built from the counts. The wording rules
// here were fixed before the first measurement.
import { commas, countText } from './counts.ts';
import type { Forecast } from './forecast.ts';

export type Design = {
	programs: number;
	workstreams: number;
	tasksPerWorkstream: number;
	planSeed: number;
	truthSeed: number;
	forecastSeed: number;
	trials: number;
	optimismPercent: number;
	slipPercent: number;
	unplannedOneIn: number;
	unplannedMaxDays: number;
};

export type Calibration = {
	of: number;
	atOrUnderP50: number;
	atOrUnderP80: number;
	atOrUnderNaive: number;
};

export type Results = { design: Design; program: Forecast; calibration: Calibration };

// What a forecast that holds percent% of the time would give out of `of`, and two standard
// errors either side of it, rounded to whole counts.
export function expectedRange(
	of: number,
	percent: number
): { expected: number; lo: number; hi: number } {
	const expected = (of * percent) / 100;
	const se = Math.sqrt(of * percent * (100 - percent)) / 100;
	return {
		expected,
		lo: Math.floor(expected - 2 * se + 0.5),
		hi: Math.floor(expected + 2 * se + 0.5)
	};
}

export function rangeText(of: number, percent: number): string {
	const { expected, lo, hi } = expectedRange(of, percent);
	return `${commas(expected)} of ${commas(of)} expected; ${commas(lo)} to ${commas(hi)} is within two standard errors`;
}

export function calibrationNote(count: number, of: number, percent: number): string {
	const { lo, hi } = expectedRange(of, percent);
	if (count < lo) return `Falls short of ${percent}%: below the range a correct forecast would give`;
	if (count > hi) {
		return 'Above the range a correct forecast would give: the forecast is more cautious than it states';
	}
	if (count * 100 < of * percent) {
		return `Below ${percent}%, within the range a correct forecast would give`;
	}
	return `At or above ${percent}%, within the range a correct forecast would give`;
}

export function percentileCell(
	count: number,
	of: number,
	percent: number
): { count: string; expected: string; reading: string } {
	return {
		count: countText(count, of),
		expected: rangeText(of, percent),
		reading: calibrationNote(count, of, percent) + '.'
	};
}

export const NAIVE_EXPECTED = 'The naive date states no confidence, so no range applies';
export const NAIVE_READING = 'Shown for comparison.';

function held(count: number, of: number, percent: number): string {
	const { lo, hi } = expectedRange(of, percent);
	if (count < lo) {
		return `The ${percent}th percentile held less often than it claims: the forecast is over-confident there.`;
	}
	if (count > hi) {
		return `The ${percent}th percentile held more often than it claims: the forecast is more cautious than it states there.`;
	}
	return `The ${percent}th percentile held about as often as it claims.`;
}

export function meaning(calibration: Calibration): string[] {
	return [
		held(calibration.atOrUnderP50, calibration.of, 50),
		held(calibration.atOrUnderP80, calibration.of, 80),
		'The forecast leaves out shared slips, unplanned work and estimates that run optimistic; the simulated programs have all three.'
	];
}
