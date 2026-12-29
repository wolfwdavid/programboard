import { describe, expect, it } from 'vitest';
import {
	NAIVE_EXPECTED,
	NAIVE_READING,
	calibrationNote,
	expectedRange,
	meaning,
	percentileCell,
	rangeText
} from './grading.ts';

describe('expectedRange', () => {
	it('gives the expected count and two standard errors either side', () => {
		// 400 at 50%: 200. Standard error sqrt(400 * 50 * 50) / 100 = 1000 / 100 = 10: 180 to 220.
		expect(expectedRange(400, 50)).toEqual({ expected: 200, lo: 180, hi: 220 });
		// 400 at 80%: 320. sqrt(400 * 80 * 20) / 100 = 800 / 100 = 8: 304 to 336.
		expect(expectedRange(400, 80)).toEqual({ expected: 320, lo: 304, hi: 336 });
		// 100 at 50%: 50. sqrt(250000) / 100 = 5: 40 to 60.
		expect(expectedRange(100, 50)).toEqual({ expected: 50, lo: 40, hi: 60 });
		// 100 at 80%: 80. sqrt(160000) / 100 = 4: 72 to 88.
		expect(expectedRange(100, 80)).toEqual({ expected: 80, lo: 72, hi: 88 });
		// 1000 at 80%: 800. sqrt(1600000) / 100 = 12.649: 800 - 25.298 = 774.702, rounded 775;
		// 825.298, rounded 825.
		expect(expectedRange(1000, 80)).toEqual({ expected: 800, lo: 775, hi: 825 });
	});
});

describe('rangeText', () => {
	it('states the expected count and the range', () => {
		expect(rangeText(400, 80)).toBe(
			'320 of 400 expected; 304 to 336 is within two standard errors'
		);
	});
});

// Cases of the wording rule on made-up counts, not expectations about any measured number.
describe('calibrationNote', () => {
	const SHORT = (percent: number) =>
		`Falls short of ${percent}%: below the range a correct forecast would give`;
	const BELOW = (percent: number) =>
		`Below ${percent}%, within the range a correct forecast would give`;
	const AT = (percent: number) =>
		`At or above ${percent}%, within the range a correct forecast would give`;
	const ABOVE =
		'Above the range a correct forecast would give: the forecast is more cautious than it states';

	it('reads a count against 80% of 400 (range 304 to 336, the line at 320)', () => {
		expect(calibrationNote(303, 400, 80)).toBe(SHORT(80));
		expect(calibrationNote(304, 400, 80)).toBe(BELOW(80));
		expect(calibrationNote(319, 400, 80)).toBe(BELOW(80));
		expect(calibrationNote(320, 400, 80)).toBe(AT(80));
		expect(calibrationNote(336, 400, 80)).toBe(AT(80));
		expect(calibrationNote(337, 400, 80)).toBe(ABOVE);
	});

	it('reads a count against 50% of 400 (range 180 to 220, the line at 200)', () => {
		expect(calibrationNote(179, 400, 50)).toBe(SHORT(50));
		expect(calibrationNote(180, 400, 50)).toBe(BELOW(50));
		expect(calibrationNote(199, 400, 50)).toBe(BELOW(50));
		expect(calibrationNote(200, 400, 50)).toBe(AT(50));
		expect(calibrationNote(220, 400, 50)).toBe(AT(50));
		expect(calibrationNote(221, 400, 50)).toBe(ABOVE);
	});
});

describe('percentileCell', () => {
	it('assembles the three texts of a row', () => {
		// 310 of 400: tenths floor((620000 + 400) / 800) = 775, so 77.5%. 310 is inside 304 to
		// 336 and below 320.
		expect(percentileCell(310, 400, 80)).toEqual({
			count: '310 of 400 (77.5%)',
			expected: '320 of 400 expected; 304 to 336 is within two standard errors',
			reading: 'Below 80%, within the range a correct forecast would give.'
		});
	});

	it('has fixed texts for the naive date', () => {
		expect(NAIVE_EXPECTED).toBe('The naive date states no confidence, so no range applies');
		expect(NAIVE_READING).toBe('Shown for comparison.');
	});
});

describe('meaning', () => {
	const LAST =
		'The forecast leaves out shared slips, unplanned work and estimates that run optimistic; the simulated programs have all three.';

	it('says in words how each percentile held, the fixed sentence last', () => {
		// 100 is below 180 and 200 is below 304: both short.
		expect(meaning({ of: 400, atOrUnderP50: 100, atOrUnderP80: 200, atOrUnderNaive: 0 })).toEqual([
			'The 50th percentile held less often than it claims: the forecast is over-confident there.',
			'The 80th percentile held less often than it claims: the forecast is over-confident there.',
			LAST
		]);
		// 190 is inside 180 to 220 and 330 is inside 304 to 336.
		expect(meaning({ of: 400, atOrUnderP50: 190, atOrUnderP80: 330, atOrUnderNaive: 0 })).toEqual([
			'The 50th percentile held about as often as it claims.',
			'The 80th percentile held about as often as it claims.',
			LAST
		]);
		// 210 is inside 180 to 220; 390 is above 336.
		expect(meaning({ of: 400, atOrUnderP50: 210, atOrUnderP80: 390, atOrUnderNaive: 0 })).toEqual([
			'The 50th percentile held about as often as it claims.',
			'The 80th percentile held more often than it claims: the forecast is more cautious than it states there.',
			LAST
		]);
	});
});
