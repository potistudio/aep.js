import type { FourCC } from "../fourcc.js";
import { FOURCC } from "../fourcc.js";

export type ChunkKind =
	| { readonly type: "leaf"; readonly data: Uint8Array; readonly rawSize?: number }
	| { readonly type: "container"; readonly listType: FourCC; readonly children: RifxChunk[] };

export interface RifxChunk {
	readonly fourcc: FourCC;
	readonly kind: ChunkKind;
}

export interface RifxFile {
	readonly chunks: RifxChunk[];
	readonly xmp: string | null;
}

export function isContainer(chunk: RifxChunk): boolean {
	return chunk.kind.type === "container";
}

export function chunkChildren(chunk: RifxChunk): RifxChunk[] {
	return chunk.kind.type === "container" ? chunk.kind.children : [];
}

export function listType(chunk: RifxChunk): FourCC | null {
	return chunk.kind.type === "container" ? chunk.kind.listType : null;
}

export function chunkData(chunk: RifxChunk): Uint8Array {
	return chunk.kind.type === "leaf" ? chunk.kind.data : new Uint8Array(0);
}

export function findByType(chunks: RifxChunk[], fourcc: FourCC): RifxChunk | undefined {
	return chunks.find((c) => c.fourcc === fourcc);
}

export function findByListType(chunks: RifxChunk[], lt: FourCC): RifxChunk | undefined {
	return chunks.find((c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === lt);
}

export function filterByType(chunks: RifxChunk[], fourcc: FourCC): RifxChunk[] {
	return chunks.filter((c) => c.fourcc === fourcc);
}

export function filterByListType(chunks: RifxChunk[], lt: FourCC): RifxChunk[] {
	return chunks.filter((c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === lt);
}

const DECODER = new TextDecoder("utf-8", { fatal: false });

export function strContents(chunk: RifxChunk): string {
	if (chunk.kind.type === "leaf") {
		return DECODER.decode(chunk.kind.data);
	}
	const utf8Chunk = findByType(chunk.kind.children, FOURCC.UTF8);
	if (utf8Chunk) {
		return DECODER.decode(chunkData(utf8Chunk));
	}
	return "";
}
