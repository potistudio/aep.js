import { AepError } from "../error.js";
import { FOURCC, readFourCC } from "../fourcc.js";
import type { RifxChunk, RifxFile } from "./chunk.js";

const DECODER = new TextDecoder("utf-8", { fatal: false });

function readBeU32(data: Uint8Array, offset: number): number {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	return view.getUint32(offset, false);
}

function parseChunks(data: Uint8Array): RifxChunk[] {
	const result: RifxChunk[] = [];
	let offset = 0;

	while (offset + 8 <= data.length) {
		const fcc = readFourCC(data, offset);
		const length = readBeU32(data, offset + 4);
		const bodyOffset = offset + 8;
		const dataLength = Math.min(length, data.length - bodyOffset);

		let chunk: RifxChunk;

		if (fcc === FOURCC.LIST || fcc === FOURCC.FOLD) {
			if (dataLength >= 4) {
				const lt = readFourCC(data, bodyOffset);
				const bodyLen = Math.max(0, dataLength - 4);
				const body = data.subarray(bodyOffset + 4, bodyOffset + 4 + bodyLen);
				const children = parseChunks(body);
				chunk = { fourcc: fcc, kind: { type: "container", listType: lt, children } };
			} else {
				chunk = { fourcc: fcc, kind: { type: "container", listType: "", children: [] } };
			}
		} else {
			const leafData = data.subarray(bodyOffset, bodyOffset + dataLength);
			chunk = {
				fourcc: fcc,
				kind: length !== dataLength
					? { type: "leaf", data: leafData, rawSize: length }
					: { type: "leaf", data: leafData },
			};
		}

		result.push(chunk);

		offset = bodyOffset + dataLength;
		// Consume padding byte for odd-length chunks.
		if (length % 2 !== 0 && offset < data.length) {
			offset += 1;
		}
	}

	return result;
}

export function parseRifx(input: Uint8Array): RifxFile {
	if (input.length < 4) throw AepError.unexpectedEof(0, 4);
	const header = readFourCC(input, 0);
	if (header !== FOURCC.RIFX) throw AepError.invalidHeader(header);

	if (input.length < 8) throw AepError.unexpectedEof(4, 4);
	const totalLength = readBeU32(input, 4);

	if (input.length < 12) throw AepError.unexpectedEof(8, 4);
	const format = readFourCC(input, 8);
	if (format !== FOURCC.EGG) throw AepError.invalidFormat(format);

	// Subtract 4 for the format identifier already consumed.
	const dataLength = Math.min(totalLength - 4, input.length - 12);
	const body = input.subarray(12, 12 + dataLength);
	const chunks = parseChunks(body);

	const xmpBytes = input.subarray(12 + dataLength);
	const xmp = xmpBytes.length > 0 ? DECODER.decode(xmpBytes) : null;

	return { chunks, xmp };
}
