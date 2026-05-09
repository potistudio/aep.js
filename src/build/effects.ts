import type { Effect, EffectParam } from "../ast/effect.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, listType } from "../rifx/chunk.js";
import { groupByMatchName, parsePropertyGroup } from "./properties.js";

export function parseEffectsParade(chunks: RifxChunk[], timeScale: number): Effect[] {
	// Find tdgp LIST for the effects parade.
	const tdgpList = chunks.find(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.TDGP,
	);
	if (!tdgpList) return [];

	const inner = chunkChildren(tdgpList);
	const effects: Effect[] = [];

	for (const group of groupByMatchName(inner)) {
		const pg = parsePropertyGroup(group.matchName, group.chunks, timeScale);
		if (!pg) continue;

		const params: EffectParam[] = [];
		for (const node of pg.properties) {
			if (node.type === "property") {
				params.push({
					matchName: node.property.matchName,
					name: node.property.name,
					value: node.property.value,
					keyframes: node.property.keyframes,
				});
			}
		}

		effects.push({
			matchName: group.matchName,
			name: pg.name,
			enabled: pg.enabled,
			params,
		});
	}

	return effects;
}
