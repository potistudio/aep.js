import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface TdsbData {
	enabled: boolean;
	dimensionsSeparated: boolean;
	lockedRatio: boolean;
}

export function parseTdsb(data: Uint8Array): TdsbData {
	if (data.length < 4) {
		throw AepError.chunkParse(FOURCC.TDSB, `tdsb too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: skip(2)
	// offset 2: byte1
	const byte1 = r.u8(2);
	const lockedRatio = (byte1 & 0x10) !== 0;
	// offset 3: byte2
	const byte2 = r.u8(3);
	const dimensionsSeparated = (byte2 & 0x02) !== 0;
	const enabled = (byte2 & 0x01) !== 0;

	return { enabled, dimensionsSeparated, lockedRatio };
}
