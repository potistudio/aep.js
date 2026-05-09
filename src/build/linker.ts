import type { Item } from "../ast/project.js";

export function linkLayers(items: Map<number, Item>): void {
	for (const [, item] of items) {
		if (item.type !== "Composition") continue;
		const comp = item.item;

		const validIds = new Set(comp.layers.map((l) => l.id));

		for (const layer of comp.layers) {
			// Validate parent reference.
			if (layer.parentLayerId !== null && !validIds.has(layer.parentLayerId)) {
				layer.parentLayerId = null;
			}

			// Clamp layer times to composition duration.
			if (layer.outPoint > comp.duration) {
				layer.outPoint = comp.duration;
			}
			if (layer.inPoint < 0.0) {
				layer.inPoint = 0.0;
			}
		}
	}
}
