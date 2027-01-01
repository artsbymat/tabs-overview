import { Workspace, WorkspaceLeaf } from 'obsidian';

export function workspaceTabs(workspace: Workspace, win: Window) {
	const leaves: WorkspaceLeaf[] = [];
	if (win === workspace.rootSplit.win) {
		workspace.iterateRootLeaves(leaf => { leaves.push(leaf); });
	} else {
		workspace.iterateAllLeaves(leaf => {
			if (leaf.getContainer().win === win) leaves.push(leaf);
		});
	}

	const panels = new Map<WorkspaceLeaf['parent'], DOMRect>();
	for (const leaf of leaves) {
		const element = leaf.view.containerEl;
		const rect = (element?.closest('.workspace-tabs') ?? element)?.getBoundingClientRect();
		if (rect?.width && rect.height) panels.set(leaf.parent, rect);
	}

	return leaves.map(leaf => {
		const panel = panels.get(leaf.parent);
		const state = leaf.getViewState();
		const path = state.state?.file;
		return {
			leaf,
			title: leaf.getDisplayText(),
			path: typeof path === 'string' ? path : '',
			type: state.type,
			panel,
			ratio: panel ? panel.width / panel.height : 4 / 3,
			x: panel?.left ?? 0,
			y: panel?.top ?? 0,
		};
	}).sort((a, b) => a.y - b.y || a.x - b.x);
}

export type Tab = ReturnType<typeof workspaceTabs>[number];
