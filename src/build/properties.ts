import type { Property, PropertyGroup, PropertyNode } from "../ast/property.js";
import { parseCdat } from "../chunks/cdat.js";
import { parseLdatItems } from "../chunks/ldat.js";
import type { Tdb4Data } from "../chunks/tdb4.js";
import { parseTdb4 } from "../chunks/tdb4.js";
import { parseTdsb } from "../chunks/tdsb.js";
import { FOURCC } from "../fourcc.js";
import { displayName } from "../matchNames.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, filterByListType, findByType, listType, strContents } from "../rifx/chunk.js";

export interface MatchNameGroup {
	matchName: string;
	chunks: RifxChunk[];
}

const DECODER = new TextDecoder("utf-8", { fatal: false });

export function groupByMatchName(chunks: RifxChunk[]): MatchNameGroup[] {
	const groups: MatchNameGroup[] = [];
	let currentName: string | null = null;
	let currentChunks: RifxChunk[] = [];

	for (const chunk of chunks) {
		if (chunk.fourcc === FOURCC.TDMN) {
			const raw = DECODER.decode(chunkData(chunk));
			const name = raw.replace(/\0/g, "").trim();

			if (name === "ADBE Group End") {
				if (currentName !== null) {
					groups.push({ matchName: currentName, chunks: currentChunks });
					currentName = null;
					currentChunks = [];
				}
				continue;
			}

			if (currentName !== null) {
				groups.push({ matchName: currentName, chunks: currentChunks });
			}
			currentName = name;
			currentChunks = [];
		} else if (currentName !== null) {
			currentChunks.push(chunk);
		}
	}

	if (currentName !== null) {
		groups.push({ matchName: currentName, chunks: currentChunks });
	}

	return groups;
}

export function parseProperty(matchName: string, chunks: RifxChunk[], timeScale: number): Property | null {
	const tdb4Chunk = findByType(chunks, FOURCC.TDB4);
	if (!tdb4Chunk) return null;

	let tdb4: Tdb4Data;
	try {
		tdb4 = parseTdb4(chunkData(tdb4Chunk));
	} catch {
		return null;
	}

	const cdatChunk = findByType(chunks, FOURCC.CDAT);
	const value = cdatChunk ? parseCdat(chunkData(cdatChunk)).slice(0, tdb4.dimensions) : [];

	let expression: string | null = null;
	if (tdb4.expressionEnabled) {
		const utf8Chunk = findByType(chunks, FOURCC.UTF8);
		if (utf8Chunk) {
			const text = strContents(utf8Chunk);
			if (text.length > 0) expression = text;
		}
	}

	const keyframes = parseKeyframes(chunks, timeScale);

	return {
		matchName,
		name: displayName(matchName),
		dimensions: tdb4.dimensions,
		value,
		isStatic: tdb4.isStatic && keyframes.length === 0,
		isSpatial: tdb4.isSpatial,
		expressionEnabled: tdb4.expressionEnabled,
		expression,
		keyframes,
	};
}

export function parsePropertyGroup(matchName: string, chunks: RifxChunk[], timeScale: number): PropertyGroup | null {
	let enabled = true;
	const tdsbChunk = findByType(chunks, FOURCC.TDSB);
	if (tdsbChunk) {
		try {
			const tdsb = parseTdsb(chunkData(tdsbChunk));
			enabled = tdsb.enabled;
		} catch {
			// keep default
		}
	}

	let name = displayName(matchName);
	const tdsnChunk = findByType(chunks, FOURCC.TDSN);
	if (tdsnChunk) {
		const custom = strContents(tdsnChunk);
		if (custom.length > 0) name = custom;
	}

	const properties: PropertyNode[] = [];
	for (const chunk of chunks) {
		if ((chunk.fourcc === FOURCC.LIST || chunk.fourcc === FOURCC.FOLD) && listType(chunk) === FOURCC.TDGP) {
			const children = chunkChildren(chunk);
			for (const group of groupByMatchName(children)) {
				const prop = parseProperty(group.matchName, group.chunks, timeScale);
				if (prop) {
					properties.push({ type: "property", property: prop });
				} else {
					const pg = parsePropertyGroup(group.matchName, group.chunks, timeScale);
					if (pg) {
						properties.push({ type: "group", group: pg });
					}
				}
			}
		}
	}

	return { matchName, name, enabled, properties };
}

function parseKeyframes(chunks: RifxChunk[], timeScale: number) {
	const result: { time: number; values: number[]; interpolationIn: "Linear"; interpolationOut: "Linear" }[] = [];

	for (const chunk of chunks) {
		if ((chunk.fourcc === FOURCC.LIST || chunk.fourcc === FOURCC.FOLD) && listType(chunk) === FOURCC.LIST_LOWER) {
			result.push(...extractKeyframesFromList(chunk, timeScale));
		}
	}

	// Also check tdbs LIST chunks.
	for (const tdbsChunk of filterByListType(chunks, FOURCC.TDBS)) {
		for (const inner of filterByListType(chunkChildren(tdbsChunk), FOURCC.LIST_LOWER)) {
			result.push(...extractKeyframesFromList(inner, timeScale));
		}
	}

	return result;
}

function extractKeyframesFromList(listChunk: RifxChunk, timeScale: number) {
	const children = chunkChildren(listChunk);
	const lhd3Chunk = findByType(children, FOURCC.LHD3);
	const ldatChunk = findByType(children, FOURCC.LDAT);

	if (!lhd3Chunk || !ldatChunk) return [];

	try {
		const items = parseLdatItems(chunkData(lhd3Chunk), chunkData(ldatChunk));
		return items.map((item) => ({
			time: timeScale > 0 ? item.timeRaw / timeScale : item.timeRaw,
			values: item.values,
			interpolationIn: "Linear" as const,
			interpolationOut: "Linear" as const,
		}));
	} catch {
		return [];
	}
}
