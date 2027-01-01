const gap = 16;
const labelHeight = 32;

export function overviewLayout(ratios: number[], width: number, height: number) {
	// Find the tallest preview that fits, keeping labels readable at every scale.
	function pack(size: number) {
		const rows: number[][] = [];
		let row: number[] = [];
		let used = 0;
		for (const ratio of ratios) {
			const card = Math.min(width, 560, Math.max(160, Math.round(size * ratio)));
			if (used + card > width && row.length) {
				rows.push(row);
				row = [];
				used = 0;
			}
			row.push(card);
			used += card + gap;
		}
		if (row.length) rows.push(row);
		return rows;
	}

	let low = 48;
	let high = 360;
	while (low < high) {
		const size = Math.ceil((low + high) / 2);
		const count = pack(size).length;
		if (count * (size + labelHeight + gap) - gap <= height) low = size;
		else high = size - 1;
	}

	const rows = pack(low);
	// Balance short trailing rows without changing the reading order.
	for (let index = rows.length - 1; index > 0; index--) {
		const previous = rows[index - 1]!;
		const current = rows[index]!;
		const total = (row: number[]) => row.reduce((sum, item) => sum + item + gap, 0);
		while (previous.length > 1) {
			const last = previous[previous.length - 1]!;
			if (total(previous) - total(current) <= last + gap) break;
			current.unshift(previous.pop()!);
		}
	}
	return { rows, size: low, gap, labelHeight };
}
