import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface IdtaData {
	itemType: number;
	id: number;
	label: number;
}

export function parseIdta(data: Uint8Array): IdtaData {
	if (data.length < 59) {
		throw AepError.chunkParse(FOURCC.IDTA, `idta too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: u16 itemType (1=folder, 4=composition, 7=footage)
	const itemType = r.u16(0);
	// offset 2: skip(14)
	// offset 16: u32 id
	const id = r.u32(16);
	// offset 20: skip(38)
	// offset 58: u8 label
	const label = r.u8(58);

	return { itemType, id, label };
}
