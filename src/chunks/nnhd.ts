import { Reader } from "../reader.js";

export interface NnhdData {
	expressionEngine: number;
}

export function parseNnhd(data: Uint8Array): NnhdData {
	if (data.length < 15) {
		return { expressionEngine: 0 };
	}

	const r = new Reader(data);
	// offset 14: u8 expressionEngine
	return { expressionEngine: r.u8(14) };
}
