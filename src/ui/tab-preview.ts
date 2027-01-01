import { App, Component, MarkdownRenderer, MarkdownView, TFile, WorkspaceLeaf } from 'obsidian';
import type { Tab } from '../workspace-tabs';

interface CachedPreview {
	path: string;
	text: string;
	element: HTMLElement;
}

function mount(target: HTMLElement, page: HTMLElement, width: number, height: number) {
	const scale = Math.min(target.clientWidth / width, target.clientHeight / height);
	page.inert = true;
	page.setCssProps({
		width: width + 'px',
		height: height + 'px',
		transform: 'translate(-50%, -50%) scale(' + scale + ')',
	});
	page.addClass('to-page');
	target.replaceChildren(page);
}

function snapshot(tab: Tab, target: HTMLElement) {
	const source = tab.leaf.view.containerEl?.querySelector<HTMLElement>('.view-content');
	if (!source?.clientWidth || !source.clientHeight || !source.childElementCount) return false;
	// Embedded web views must never be instantiated a second time.
	if (source.querySelector('iframe, webview, object, embed, video, audio, script, style, link, [srcset]')) return false;
	if (source.querySelectorAll('*').length > 2000) return false;
	for (const image of Array.from(source.querySelectorAll('img'))) {
		if (/^(https?:|\/\/)/i.test(image.src)) return false;
	}
	const canvases = source.querySelectorAll('canvas');
	let pixels = 0;
	for (const canvas of Array.from(canvases)) {
		pixels += canvas.width * canvas.height;
		if (pixels > 4000000) return false;
	}
	const copy = source.cloneNode(true) as HTMLElement;
	for (const node of Array.from(copy.querySelectorAll('[id]'))) node.removeAttribute('id');
	for (const [index, canvas] of Array.from(copy.querySelectorAll('canvas')).entries()) {
		const original = canvases[index]!;
		if (original.width && original.height) canvas.getContext('2d')?.drawImage(original, 0, 0);
	}
	mount(target, copy, source.clientWidth, source.clientHeight);
	copy.scrollTop = source.scrollTop;
	copy.scrollLeft = source.scrollLeft;
	const selector = '.cm-scroller, .markdown-preview-view, .pdf-viewer-container, .image-container';
	const originals = source.querySelectorAll(selector);
	copy.querySelectorAll(selector).forEach((node, index) => {
		const original = originals[index]!;
		node.scrollTop = original.scrollTop;
		node.scrollLeft = original.scrollLeft;
	});
	return true;
}

export class TabPreviews {
	private cache = new WeakMap<WorkspaceLeaf, CachedPreview>();

	constructor(private app: App) {}

	async show(tab: Tab, target: HTMLElement, owner: Component) {
		if (!target.isConnected || !target.clientWidth || !target.clientHeight) return;
		try {
			if (snapshot(tab, target) || tab.type !== 'markdown') return;
			const text = await this.excerpt(tab);
			if (!text || !target.isConnected) return;
			const cached = this.cache.get(tab.leaf);
			let page: HTMLElement;
			if (cached?.text === text && cached.path === tab.path) {
				page = cached.element.cloneNode(true) as HTMLElement;
			} else {
				const lifetime = owner.addChild(new Component());
				try {
					const rendered = target.ownerDocument.createDocumentFragment().createDiv({
						cls: 'markdown-preview-view markdown-rendered to-reading',
					});
					await MarkdownRenderer.render(this.app, text, rendered, tab.path, lifetime);
					if (!target.isConnected || !rendered.childElementCount) return;
					page = rendered.cloneNode(true) as HTMLElement;
					if (!page.querySelector('img, canvas, .internal-embed, [id]')) {
						this.cache.set(tab.leaf, { text, path: tab.path, element: page.cloneNode(true) as HTMLElement });
					}
				} finally {
					if (target.isConnected) owner.removeChild(lifetime);
				}
			}
			mount(target, page, 800, 800 * target.clientHeight / target.clientWidth);
		} catch {
			// A closed view or unavailable file leaves the original icon in place.
		}
	}

	private async excerpt(tab: Tab) {
		const view = tab.leaf.view;
		let content: string;
		if (view instanceof MarkdownView) {
			const line = Math.min(79, view.editor.lastLine());
			content = view.editor.getRange({ line: 0, ch: 0 }, { line, ch: view.editor.getLine(line).length });
		} else {
			const file = this.app.vault.getAbstractFileByPath(tab.path);
			if (!(file instanceof TFile) || file.stat.size > 512000) return '';
			content = await this.app.vault.cachedRead(file);
		}
		// Avoid executing plugin code blocks or loading external media in thumbnails.
		return content.slice(0, 5000)
			.replace(/^---\r?\n[\s\S]*?\n---(?:\r?\n|$)/, '')
			.replace(/(`{3,}|~{3,}).*$/gm, '$1')
			.replace(/!\[/g, '[')
			.replace(/</g, '&lt;').trim();
	}
}
