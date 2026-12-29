import { describe, expect, it } from 'vitest';
import { commas, countText, days, differenceText, ranked } from './counts.ts';

describe('commas', () => {
	it('puts a comma before the last three digits from 1000 up', () => {
		expect(commas(0)).toBe('0');
		expect(commas(999)).toBe('999');
		expect(commas(1000)).toBe('1,000');
		expect(commas(2000)).toBe('2,000');
		expect(commas(12345)).toBe('12,345');
	});
});

describe('countText', () => {
	it('gives the count, the total and the percentage to one decimal, rounded half up', () => {
		// Tenths of a percent are floor((2000 * count + of) / (2 * of)).
		// 200 of 400: floor(400400 / 800) = 500, so 50.0%.
		expect(countText(200, 400)).toBe('200 of 400 (50.0%)');
		// 1 of 3: floor(2003 / 6) = 333, so 33.3% (33.33... rounds down).
		expect(countText(1, 3)).toBe('1 of 3 (33.3%)');
		// 2 of 3: floor(4003 / 6) = 667, so 66.7% (66.66... rounds up).
		expect(countText(2, 3)).toBe('2 of 3 (66.7%)');
		// 2000 of 2000: floor(4002000 / 4000) = 1000, so 100.0%.
		expect(countText(2000, 2000)).toBe('2,000 of 2,000 (100.0%)');
	});

	it('does not divide by zero', () => {
		expect(countText(0, 0)).toBe('not defined (0 of 0)');
	});
});

describe('days', () => {
	it('uses the singular for one day only', () => {
		expect(days(1)).toBe('1 working day');
		expect(days(0)).toBe('0 working days');
		expect(days(7)).toBe('7 working days');
	});
});

describe('differenceText', () => {
	it('says how far a value is from the naive date, and on which side', () => {
		expect(differenceText(9, 7)).toBe('2 working days later than the naive date');
		expect(differenceText(8, 7)).toBe('1 working day later than the naive date');
		expect(differenceText(5, 7)).toBe('2 working days earlier than the naive date');
		expect(differenceText(7, 7)).toBe('the same as the naive date');
	});
});

describe('ranked', () => {
	it('lists the counted entries, largest first, equal counts by id', () => {
		// C has no count and is left out; A and B both have 3 and A comes first.
		expect(ranked({ B: 3, A: 3, C: 0, D: 5 })).toEqual([
			{ id: 'D', count: 5 },
			{ id: 'A', count: 3 },
			{ id: 'B', count: 3 }
		]);
		expect(ranked({ A: 0, B: 0 })).toEqual([]);
	});
});
