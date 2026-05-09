import type { Effect, EffectParam } from "../ast/effect.js";
import { parseTdsb } from "../chunks/tdsb.js";
import { FOURCC } from "../fourcc.js";
import { displayName } from "../matchNames.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, findByListType, findByType } from "../rifx/chunk.js";
import { groupByMatchName, parseProperty } from "./properties.js";

const DECODER = new TextDecoder("utf-8", { fatal: false });

// Reads "Utf8"(4) + BE u32 length(4) + UTF-8 string — used by fnam and tdsn inside tdbs
function readUtf8Chunk(data: Uint8Array): string {
	if (data.length < 8) return "";
	const view = new DataView(data.buffer, data.byteOffset);
	const len = view.getUint32(4, false);
	return DECODER.decode(data.slice(8, 8 + len));
}

export function parseEffectsParade(chunks: RifxChunk[], timeScale: number): Effect[] {
	const tdgpList = findByListType(chunks, FOURCC.TDGP);
	if (!tdgpList) return [];

	const effects: Effect[] = [];

	for (const group of groupByMatchName(chunkChildren(tdgpList))) {
		const sspc = findByListType(group.chunks, FOURCC.SSPC);
		if (!sspc) continue;

		const sspcChildren = chunkChildren(sspc);

		const fnamChunk = findByType(sspcChildren, FOURCC.FNAM);
		const name = fnamChunk ? readUtf8Chunk(chunkData(fnamChunk)) : displayName(group.matchName);

		// Param values are inside the LIST tdgp nested within sspc
		const valueTdgp = findByListType(sspcChildren, FOURCC.TDGP);
		if (!valueTdgp) {
			effects.push({ matchName: group.matchName, name, enabled: true, params: [] });
			continue;
		}

		const valueTdgpChildren = chunkChildren(valueTdgp);

		let enabled = true;
		const tdsbChunk = findByType(valueTdgpChildren, FOURCC.TDSB);
		if (tdsbChunk) {
			try {
				enabled = parseTdsb(chunkData(tdsbChunk)).enabled;
			} catch {
				// keep default
			}
		}

		const params: EffectParam[] = [];
		for (const paramGroup of groupByMatchName(valueTdgpChildren)) {
			if (paramGroup.matchName === "ADBE Effect Built In Params") continue;

			// tdb4/cdat live inside LIST tdbs, not directly in paramGroup.chunks
			const tdbsChunk = findByListType(paramGroup.chunks, FOURCC.TDBS);
			if (!tdbsChunk) continue;

			const tdbsChildren = chunkChildren(tdbsChunk);
			const prop = parseProperty(paramGroup.matchName, tdbsChildren, timeScale);
			if (!prop) continue;

			// tdsn inside tdbs holds the localized UI display name
			const tdsnChunk = findByType(tdbsChildren, FOURCC.TDSN);
			const paramName = tdsnChunk ? readUtf8Chunk(chunkData(tdsnChunk)) || prop.name : prop.name;

			params.push({
				matchName: prop.matchName,
				name: paramName,
				value: prop.value,
				keyframes: prop.keyframes,
			});
		}

		effects.push({ matchName: group.matchName, name, enabled, params });
	}

	return effects;
}
