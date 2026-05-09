export function parseCdat(data: Uint8Array): number[] {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const count = Math.floor(data.length / 8);
	const result: number[] = new Array(count);
	for (let i = 0; i < count; i++) {
		result[i] = view.getFloat64(i * 8, false);
	}
	return result;
}
