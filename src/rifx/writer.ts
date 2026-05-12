import type { RifxChunk, RifxFile } from "./chunk.js";

const ENCODER = new TextEncoder();

function writeFourCC(buf: Uint8Array, offset: number, fcc: string): void {
	buf[offset] = fcc.charCodeAt(0) & 0xff;
	buf[offset + 1] = fcc.charCodeAt(1) & 0xff;
	buf[offset + 2] = fcc.charCodeAt(2) & 0xff;
	buf[offset + 3] = fcc.charCodeAt(3) & 0xff;
}

/**
 * The declared size value written in the chunk's own size field.
 * For leafs parsed with a clamped size (rawSize present), use rawSize to
 * preserve the original bytes — the actual data on disk is shorter.
 */
function declaredSize(chunk: RifxChunk): number {
	if (chunk.kind.type === "leaf") return chunk.kind.rawSize ?? chunk.kind.data.length;
	return containerBodySize(chunk);
}

/** Body size of a container chunk (what goes in its own size field). */
function containerBodySize(chunk: RifxChunk): number {
	if (chunk.kind.type !== "container") return 0;
	let s = 4; // listType FourCC
	for (const child of chunk.kind.children) {
		s += diskFootprint(child);
	}
	return s;
}

/**
 * Total bytes a chunk occupies on disk: header(8) + written body + optional pad byte.
 * Padding is governed by the DECLARED size parity (rawSize when present), not data.length,
 * so that containers with raw-data bodies serialize to the same byte count as the original.
 */
function diskFootprint(chunk: RifxChunk): number {
	const ds = declaredSize(chunk);
	if (chunk.kind.type === "leaf") {
		return 8 + chunk.kind.data.length + (ds & 1);
	}
	return 8 + ds + (ds & 1);
}

function writeChunks(chunks: RifxChunk[], buf: Uint8Array, view: DataView, off: number): number {
	for (const chunk of chunks) {
		const ds = declaredSize(chunk);
		writeFourCC(buf, off, chunk.fourcc);
		view.setUint32(off + 4, ds, false);
		off += 8;

		if (chunk.kind.type === "container") {
			writeFourCC(buf, off, chunk.kind.listType);
			off += 4;
			off = writeChunks(chunk.kind.children, buf, view, off);
		} else {
			buf.set(chunk.kind.data, off);
			off += chunk.kind.data.length;
		}

		if (ds & 1) buf[off++] = 0;
	}
	return off;
}

function totalChunksBytes(chunks: RifxChunk[]): number {
	let n = 0;
	for (const c of chunks) n += diskFootprint(c);
	return n;
}

export function serializeRifx(file: RifxFile): Uint8Array {
	const chunksBytes = totalChunksBytes(file.chunks);
	const xmpBytes = file.xmp ? ENCODER.encode(file.xmp) : new Uint8Array(0);
	// [RIFX(4)][size(4)][Egg!(4)][chunks][xmp]
	const buf = new Uint8Array(12 + chunksBytes + xmpBytes.length);
	const view = new DataView(buf.buffer);

	writeFourCC(buf, 0, "RIFX");
	view.setUint32(4, 4 + chunksBytes, false); // totalLength = "Egg!"(4) + chunks
	writeFourCC(buf, 8, "Egg!");

	let off = 12;
	off = writeChunks(file.chunks, buf, view, off);
	if (xmpBytes.length > 0) buf.set(xmpBytes, off);

	return buf;
}
