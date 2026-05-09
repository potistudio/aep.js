import { itemTypeFromRaw } from "../ast/enums.js";
import type { FolderItem, Item } from "../ast/project.js";
import type { IdtaData } from "../chunks/idta.js";
import { parseIdta } from "../chunks/idta.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkData, findByType, strContents } from "../rifx/chunk.js";
import { parseComposition } from "./comp.js";
import { parseFootage } from "./footage.js";

export function parseItem(chunks: RifxChunk[]): Item | null {
	const idtaChunk = findByType(chunks, FOURCC.IDTA);
	if (!idtaChunk) return null;

	let idta: IdtaData;
	try {
		idta = parseIdta(chunkData(idtaChunk));
	} catch {
		return null;
	}

	const itemType = itemTypeFromRaw(idta.itemType);
	if (!itemType) return null;

	const utf8Chunk = findByType(chunks, FOURCC.UTF8);
	const name = utf8Chunk ? strContents(utf8Chunk) || `Item ${idta.id}` : `Item ${idta.id}`;

	switch (itemType) {
		case "Composition": {
			const comp = parseComposition(chunks, idta.id, name, idta.label);
			return comp ? { type: "Composition", item: comp } : null;
		}
		case "Footage": {
			const footage = parseFootage(chunks, idta.id, name, idta.label);
			return { type: "Footage", item: footage };
		}
		case "Folder": {
			const folder: FolderItem = { id: idta.id, name, label: idta.label, children: [] };
			return { type: "Folder", item: folder };
		}
	}
}
