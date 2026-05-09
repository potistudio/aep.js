import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface Lhd3Data {
	keyframeCount: number;
	keyframeSize: number;
}

export function parseLhd3(data: Uint8Array): Lhd3Data {
	if (data.length < 9) {
		throw AepError.chunkParse(FOURCC.LHD3, `lhd3 too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: skip(3)
	// offset 3: u16 keyframeCount
	const keyframeCount = r.u16(3);
	// offset 5: skip(2)
	// offset 7: u16 keyframeSize
	const keyframeSize = r.u16(7);

	return { keyframeCount, keyframeSize };
}
