import { parseLhd3 } from "./lhd3.js";

export interface LdatItem {
	timeRaw: number;
	values: number[];
}

export function parseLdatItems(lhd3Data: Uint8Array, ldatData: Uint8Array): LdatItem[] {
	const header = parseLhd3(lhd3Data);
	if (header.keyframeCount === 0 || header.keyframeSize === 0) {
		return [];
	}

	const kfSize = header.keyframeSize;
	if (kfSize < 4) return [];

	const view = new DataView(ldatData.buffer, ldatData.byteOffset, ldatData.byteLength);
	const result: LdatItem[] = [];
	const count = Math.min(header.keyframeCount, Math.floor(ldatData.length / kfSize));

	for (let i = 0; i < count; i++) {
		const base = i * kfSize;
		const timeRaw = view.getInt32(base, false);

		const valueCount = Math.floor((kfSize - 4) / 8);
		const values: number[] = new Array(valueCount);
		for (let j = 0; j < valueCount; j++) {
			values[j] = view.getFloat64(base + 4 + j * 8, false);
		}

		result.push({ timeRaw, values });
	}

	return result;
}
