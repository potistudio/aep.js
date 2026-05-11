import type { Item, Project } from "../ast/project.js";
import { parseHead } from "../chunks/head.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk, RifxFile } from "../rifx/chunk.js";
import { chunkChildren, chunkData, filterByListType, findByListType, findByType } from "../rifx/chunk.js";
import { parseItem } from "./items.js";
import { linkLayers } from "./linker.js";
import { parseRenderQueue } from "./renderqueue.js";

interface FolderParseResult {
	items: Map<number, Item>;
	compositionIds: number[];
	footageIds: number[];
}

function parseFolderItems(chunks: RifxChunk[]): FolderParseResult {
	const result: FolderParseResult = {
		items: new Map(),
		compositionIds: [],
		footageIds: [],
	};

	for (const itemFold of filterByListType(chunks, FOURCC.ITEM)) {
		const children = chunkChildren(itemFold);
		const item = parseItem(children);
		if (!item) continue;

		let id: number;
		switch (item.type) {
			case "Composition":
				id = item.item.id;
				result.compositionIds.push(id);
				break;
			case "Footage":
				id = item.item.id;
				result.footageIds.push(id);
				break;
			case "Folder": {
				id = item.item.id;
				const sfolderChunk = findByListType(children, FOURCC.SFDR);
				if (sfolderChunk) {
					const sub = parseFolderItems(chunkChildren(sfolderChunk));
					for (const [k, v] of sub.items) result.items.set(k, v);
					result.compositionIds.push(...sub.compositionIds);
					result.footageIds.push(...sub.footageIds);
				}
				break;
			}
		}

		result.items.set(id, item);
	}

	return result;
}

export function buildProject(rifx: RifxFile): Project {
	let aeVersion = "unknown";
	let fileRevision = 0;

	const headChunk = findByType(rifx.chunks, FOURCC.HEAD);
	if (headChunk) {
		try {
			const head = parseHead(chunkData(headChunk));
			aeVersion = `${head.aeVersionMajor}.${head.aeVersionMinor}.${head.aeVersionPatch}`;
			fileRevision = head.fileRevision;
		} catch {
			// keep defaults
		}
	}

	const rootFolder = findByListType(rifx.chunks, FOURCC.FOLD);
	const parsed = rootFolder
		? parseFolderItems(chunkChildren(rootFolder))
		: { items: new Map<number, Item>(), compositionIds: [], footageIds: [] };

	linkLayers(parsed.items);

	return {
		aeVersion,
		fileRevision,
		items: parsed.items,
		compositionIds: parsed.compositionIds,
		footageIds: parsed.footageIds,
		xmp: rifx.xmp,
		renderQueue: parseRenderQueue(rifx.chunks),
	};
}
