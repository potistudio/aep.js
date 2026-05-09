export class Reader {
	private view: DataView;
	readonly data: Uint8Array;

	constructor(data: Uint8Array) {
		this.data = data;
		this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	}

	u8(offset: number): number {
		return this.view.getUint8(offset);
	}

	u16(offset: number): number {
		return this.view.getUint16(offset, false);
	}

	u32(offset: number): number {
		return this.view.getUint32(offset, false);
	}

	i32(offset: number): number {
		return this.view.getInt32(offset, false);
	}

	f64(offset: number): number {
		return this.view.getFloat64(offset, false);
	}

	fourcc(offset: number): string {
		return String.fromCharCode(
			this.view.getUint8(offset),
			this.view.getUint8(offset + 1),
			this.view.getUint8(offset + 2),
			this.view.getUint8(offset + 3),
		);
	}

	subarray(start: number, end?: number): Uint8Array {
		return this.data.subarray(start, end);
	}

	get length(): number {
		return this.data.length;
	}
}
