// Texts built from counts and day differences. Integer arithmetic only, no locale function.

// A non-negative integer below one million.
export function commas(n: number): string {
	if (n < 1000) return String(n);
	return `${Math.floor(n / 1000)},${String(n % 1000).padStart(3, '0')}`;
}

// "948 of 1,000 (94.8%)": the percentage to one decimal, rounded half up on integers.
export function countText(count: number, of: number): string {
	if (of === 0) return 'not defined (0 of 0)';
	const tenths = Math.floor((2000 * count + of) / (2 * of));
	return `${commas(count)} of ${commas(of)} (${Math.floor(tenths / 10)}.${tenths % 10}%)`;
}

export function days(n: number): string {
	return n === 1 ? '1 working day' : `${n} working days`;
}

export function differenceText(value: number, naive: number): string {
	if (value > naive) return `${days(value - naive)} later than the naive date`;
	if (value < naive) return `${days(naive - value)} earlier than the naive date`;
	return 'the same as the naive date';
}

// The entries counted at least once, largest count first, equal counts in order of id.
export function ranked(criticality: Record<string, number>): { id: string; count: number }[] {
	return Object.entries(criticality)
		.filter(([, count]) => count > 0)
		.map(([id, count]) => ({ id, count }))
		.sort((a, b) => b.count - a.count || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
