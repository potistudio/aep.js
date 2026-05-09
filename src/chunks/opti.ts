const DECODER = new TextDecoder("utf-8", { fatal: false });

export interface OptiData {
	assetType: string;
	solidColor: [number, number, number, number] | null;
	width: number | null;
	height: number | null;
}

export function parseOpti(data: Uint8Array): OptiData {
	if (data.length < 16) {
		return { assetType: "unknown", solidColor: null, width: null, height: null };
	}

	// offset 6: 4-char type code
	const typeCode = DECODER.decode(data.subarray(6, 10));

	if (typeCode === "Soli" && data.length >= 24) {
		// offset 14: u16 width
		const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
		const width = view.getUint16(14, false);
		// offset 18: u16 height
		const height = view.getUint16(18, false);
		// offset 22: ARGB color bytes
		const a = data[22] ?? 0;
		const r = data[23] ?? 0;
		const g = data.length > 24 ? (data[24] ?? 0) : 0;
		const b = data.length > 25 ? (data[25] ?? 0) : 0;
		return { assetType: typeCode, solidColor: [a, r, g, b], width, height };
	}

	return { assetType: typeCode, solidColor: null, width: null, height: null };
}
