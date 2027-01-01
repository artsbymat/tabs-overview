import { TabPreviews } from './ui/tab-preview';
import { Plugin } from 'obsidian';
import { TabsOverview } from './ui/tabs-overview-modal';

export default class TabsOverviewPlugin extends Plugin {
	onload() {
		const previews = new TabPreviews(this.app);
		let overview: TabsOverview | null = null;
		this.addCommand({
			id: 'toggle-overview',
			name: 'Toggle overview',
			callback: () => {
				if (overview) {
					overview.close();
					return;
				}
				overview = new TabsOverview(this.app, previews, () => { overview = null; });
				overview.open();
			},
		});
		this.register(() => overview?.close());
	}
}
