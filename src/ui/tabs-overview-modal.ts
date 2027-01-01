import { App, Component, Modal, Notice, setIcon } from 'obsidian';
import { TabPreviews } from './tab-preview';
import { splitLayout } from '../layout/split-layout';
import { overviewLayout } from '../layout/overview-layout';
import { Tab, workspaceTabs } from '../workspace-tabs';

export class TabsOverview extends Modal {
	private lifetime = new Component();
	private previewLifetime = new Component();
	private dragging = false;
	private search = this.contentEl.createEl('input', {
		type: 'search', placeholder: 'Filter tabs', attr: { 'aria-label': 'Filter tabs' },
	});
	private viewport = this.contentEl.createDiv('to-viewport');
	private grid = this.viewport.createDiv('to-grid');
	private cards: HTMLButtonElement[] = [];
	private tabs: Tab[] = [];
	private selected = 0;
	private observer?: IntersectionObserver;
	private previews = new Map<HTMLElement, Tab>();
	private win = activeWindow;

	constructor(app: App, private renderer: TabPreviews, private closed: () => void) {
		super(app);
		this.modalEl.addClass('tabs-overview');
		this.setTitle('Tabs overview');
	}

	onOpen() {
		this.lifetime.load();
		this.observer = new IntersectionObserver(entries => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				const target = entry.target as HTMLElement;
				const tab = this.previews.get(target);
				this.observer?.unobserve(target);
				if (tab) void this.renderer.show(tab, target, this.previewLifetime);
			}
		}, { root: this.viewport });
		const resize = new ResizeObserver(() => this.render());
		resize.observe(this.viewport);
		this.lifetime.register(() => resize.disconnect());
		let frame: number | undefined;
		this.lifetime.registerEvent(this.app.workspace.on('layout-change', () => {
			if (frame !== undefined) return;
			frame = this.win.requestAnimationFrame(() => {
				frame = undefined;
				this.render();
			});
		}));
		this.lifetime.register(() => {
			if (frame !== undefined) this.win.cancelAnimationFrame(frame);
		});
		// A cancelled drag can lose dragend when the pointer leaves the window.
		const finishDrag = () => {
			if (this.dragging) this.close();
		};
		this.lifetime.registerDomEvent(this.win, 'dragend', finishDrag, true);
		this.lifetime.registerDomEvent(this.win, 'pointerdown', finishDrag, true);
		this.lifetime.registerDomEvent(this.search, 'input', () => this.render());
		this.lifetime.registerDomEvent(this.modalEl, 'keydown', event => {
			if (event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
			if (event.key === 'Enter') {
				if (this.grid.querySelector('.to-close:focus')) return;
				event.preventDefault();
				this.cards[this.selected]?.click();
			} else if (event.key.startsWith('Arrow')) {
				if (event.target === this.search && ['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
				event.preventDefault();
				this.move(event.key);
			} else if (event.target !== this.search && event.key.length === 1 && event.key !== ' ') {
				this.search.focus();
			}
		});
		this.render();
		this.cards[this.selected]?.focus();
	}

	private render() {
		if (this.dragging || !this.viewport.clientWidth) return;
		const workspace = this.app.workspace;
		const allTabs = workspaceTabs(workspace, this.win);
		const active = workspace.getMostRecentLeaf(allTabs[0]?.leaf.getContainer());
		const previous = this.tabs[this.selected]?.leaf ?? active;
		const query = this.search.value.toLowerCase();
		const hadFocus = this.grid.contains(this.win.document.activeElement);
		this.tabs = allTabs.filter(tab => tab.title.toLowerCase().includes(query));
		this.observer?.disconnect();
		this.previews.clear();
		this.previewLifetime.unload();
		this.previewLifetime = new Component();
		this.previewLifetime.load();
		this.grid.empty();
		this.cards = [];
		if (!this.tabs.length) {
			this.selected = 0;
			this.grid.removeClass('has-splits');
			this.grid.createDiv({ text: query ? 'No matching tabs' : 'No open tabs' });
			this.search.focus();
			return;
		}
		const groups = splitLayout(this.tabs, this.viewport.clientWidth, this.viewport.clientHeight);
		this.grid.toggleClass('has-splits', groups.length > 1);
		this.tabs = groups.flatMap(group => group.tabs);
		const retained = this.tabs.findIndex(tab => tab.leaf === previous);
		this.selected = retained >= 0 ? retained : Math.max(0, Math.min(this.selected, this.tabs.length - 1));
		for (const group of groups) {
			const panel = this.grid.createDiv('to-panel');
			if (groups.length > 1) {
				panel.setCssProps({
					left: group.left + 'px', top: group.top + 'px',
					width: group.width + 'px', height: group.height + 'px',
				});
			}
			this.renderPanel(panel, group.tabs, panel.clientWidth, panel.clientHeight, active);
		}
		this.select(this.selected);
		if (hadFocus) this.cards[this.selected]?.focus();
	}

	private renderPanel(container: HTMLElement, tabs: Tab[], width: number, height: number, active: Tab['leaf'] | null) {
		const start = this.cards.length;
		const layout = overviewLayout(tabs.map(tab => tab.ratio), width, height);
		container.setCssProps({ '--to-gap': layout.gap + 'px', '--to-label': layout.labelHeight + 'px' });
		for (const widths of layout.rows) {
			const row = container.createDiv('to-row');
			for (const width of widths) {
				const index = this.cards.length;
				const tab = tabs[index - start]!;
				const tile = row.createDiv('to-tile');
				const card = tile.createEl('button', { cls: 'to-card', title: tab.path || tab.title });
				if (tabs.length === 1 && this.grid.hasClass('has-splits')) {
					container.addClass('is-single');
				} else {
					card.setCssProps({ width: width + 'px', height: layout.size + layout.labelHeight + 'px' });
				}
				if (tab.leaf === active) card.setAttribute('aria-current', 'true');
				const body = card.createSpan('to-preview');
				setIcon(body, tab.leaf.view.getIcon() || 'file');
				card.createSpan({ cls: 'to-label', text: tab.title });
				body.setAttribute('aria-hidden', 'true');
				this.previews.set(body, tab);
				this.observer?.observe(body);
				card.onfocus = () => this.select(index);
				card.onclick = () => { void this.activate(tab); };
				card.draggable = true;
				card.ondragstart = event => this.startDrag(event, tab);
				this.cards.push(card);

				const label = 'Close tab ' + tab.title;
				const close = tile.createEl('button', {
					cls: 'to-close', title: label, attr: { 'aria-label': label },
				});
				setIcon(close, 'x');
				close.onclick = () => {
					if (!close.isConnected) return;
					tab.leaf.detach();
					this.render();
					this.cards[this.selected]?.focus();
				};
			}
		}
	}

	private startDrag(event: DragEvent, tab: Tab) {
		// This is the internal entry point used by Obsidian's tab headers.
		const workspace = this.app.workspace as typeof this.app.workspace & {
			onDragLeaf?: (event: DragEvent, leaf: Tab['leaf']) => void;
		};
		if (!event.dataTransfer || typeof workspace.onDragLeaf !== 'function') {
			event.preventDefault();
			new Notice('Tab dragging is unavailable in this version.');
			return;
		}
		try {
			workspace.onDragLeaf(event, tab.leaf);
		} catch {
			event.preventDefault();
			new Notice('Could not start dragging this tab.');
			return;
		}
		if (event.defaultPrevented) return;
		this.dragging = true;
		this.shouldRestoreSelection = false;
		// Chromium needs the drag source attached until dragend, including on Escape.
		this.win.requestAnimationFrame(() => {
			if (this.dragging) this.containerEl.addClass('tabs-overview-dragging');
		});
	}

	private select(index: number) {
		this.selected = index;
		this.cards.forEach((card, position) => {
			card.toggleClass('is-selected', position === index);
			card.tabIndex = position === index ? 0 : -1;
			const close = card.nextElementSibling as HTMLButtonElement;
			close.tabIndex = card.tabIndex;
		});
		this.cards[index]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
	}

	private move(key: string) {
		const origin = this.cards[this.selected]?.getBoundingClientRect();
		if (!origin) return;
		const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
		const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
		let best = Infinity;
		let next = this.selected;
		this.cards.forEach((card, index) => {
			const rect = card.getBoundingClientRect();
			const dx = rect.left - origin.left + (rect.width - origin.width) / 2;
			const dy = rect.top - origin.top + (rect.height - origin.height) / 2;
			const distance = sign * (horizontal ? dx : dy);
			if (distance <= 1) return;
			const score = distance + Math.abs(horizontal ? dy : dx) * 2;
			if (score < best) {
				best = score;
				next = index;
			}
		});
		this.cards[next]?.focus();
	}

	private async activate(tab: Tab) {
		const workspace = this.app.workspace;
		if (!workspaceTabs(workspace, this.win).some(item => item.leaf === tab.leaf)) {
			this.render();
			return;
		}
		this.shouldRestoreSelection = false;
		this.close();
		try {
			await workspace.revealLeaf(tab.leaf);
			workspace.setActiveLeaf(tab.leaf, { focus: true });
		} catch {
			new Notice('Could not activate this tab.');
		}
	}

	onClose() {
		this.dragging = false;
		this.lifetime.unload();
		this.previewLifetime.unload();
		this.observer?.disconnect();
		this.previews.clear();
		this.contentEl.empty();
		this.closed();
	}
}
