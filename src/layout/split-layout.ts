import type { Tab } from '../workspace-tabs';

export function splitLayout(tabs: Tab[], width: number, height: number) {
	const byParent = new Map<Tab['leaf']['parent'], Tab[]>();
	for (const tab of tabs) {
		const parent = tab.leaf.parent;
		const group = byParent.get(parent) ?? [];
		group.push(tab);
		byParent.set(parent, group);
	}
	const groups = Array.from(byParent.values());
	const panels = groups.map(group => group[0]!.panel);
	if (groups.length < 2 || panels.some(panel => !panel)) {
		return [{ tabs, left: 0, top: 0, width, height }];
	}

	// Project the actual panel boundaries, including nested and uneven splits.
	const rects = panels.filter((panel): panel is DOMRect => !!panel);
	const left = Math.min(...rects.map(rect => rect.left));
	const top = Math.min(...rects.map(rect => rect.top));
	const spanX = Math.max(...rects.map(rect => rect.right)) - left;
	const spanY = Math.max(...rects.map(rect => rect.bottom)) - top;
	const scaleX = Math.max(width / spanX, 184 / Math.min(...rects.map(rect => rect.width)));
	const scaleY = Math.max(height / spanY, 152 / Math.min(...rects.map(rect => rect.height)));
	return groups.map((members, index) => {
		const rect = rects[index]!;
		return {
			tabs: members,
			left: Math.round((rect.left - left) * scaleX) + 5,
			top: Math.round((rect.top - top) * scaleY) + 5,
			width: Math.floor(rect.width * scaleX) - 10,
			height: Math.floor(rect.height * scaleY) - 10,
		};
	});
}
