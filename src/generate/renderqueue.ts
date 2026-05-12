import type { RenderQueueItem, RenderQueueOutputModule } from "../ast/project.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, filterByListType, findByListType, findByType, listType } from "../rifx/chunk.js";

const ENCODER = new TextEncoder();

// ── chunk constructors ──────────────────────────────────────────────────────

function leaf(fourcc: string, data: Uint8Array): RifxChunk {
	return { fourcc, kind: { type: "leaf", data } };
}

function container(fourcc: string, lt: string, children: RifxChunk[]): RifxChunk {
	return { fourcc, kind: { type: "container", listType: lt, children } };
}

function writeFCC(buf: Uint8Array, off: number, fcc: string): void {
	for (let i = 0; i < 4; i++) buf[off + i] = (fcc.charCodeAt(i) || 0) & 0xff;
}

// ── binary builders ─────────────────────────────────────────────────────────

/**
 * Build / patch the outer LRdr LIST "list" ldat body (128 bytes fixed).
 * binary-format.md §4.19 — offsets are body-relative.
 */
function buildOuterLdatBody(item: RenderQueueItem, orig?: Uint8Array): Uint8Array {
	const data: Uint8Array = orig ? orig.slice() : (() => {
		const d = new Uint8Array(128);
		const v = new DataView(d.buffer);
		v.setUint32(0, 0x00050000, false);  // version tag
		v.setUint32(4, 0x00000028, false);  // unknown
		v.setUint32(12, 0x00000001, false); // unknown
		v.setUint32(20, 0x00000001, false); // unknown
		v.setUint32(24, 0x00010000, false); // unknown
		v.setUint32(28, 0x00010000, false); // unknown
		d.fill(0xff, 52, 84);               // output-range sentinel
		d[47] = 0x01;
		d[89] = 0x01;
		return d;
	})();

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	view.setUint32(8, item.compId, false);
	if (data.length > 41) data[41] = item.outputEnabled ? 1 : 0;
	if (data.length >= 62) {
		// RenderQueue.md: quality/resX/resY at absolute 64/66/68 = body 56/58/60
		view.setUint16(56, item.quality, false);
		view.setUint16(58, item.resolutionX, false);
		view.setUint16(60, item.resolutionY, false);
	}
	return data;
}

/**
 * Build / patch the inner LItm LIST "list" ldat body.
 * RenderQueue.md — video/audio/crop settings.
 */
function buildInnerLitmLdatBody(item: RenderQueueItem, orig?: Uint8Array): Uint8Array {
	const data = orig ? orig.slice() : new Uint8Array(56);
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	if (data.length >= 16) view.setUint32(12, item.useRegionOfInterest ? 0x38 : 0x28, false);
	if (data.length > 23) data[23] = item.videoOutputEnabled ? 1 : 0;
	if (data.length > 35) data[35] = item.resizeEnabled ? 1 : 0;
	if (data.length > 39) data[39] = item.cropEnabled ? 1 : 0;
	if (data.length >= 42) view.setUint16(40, item.cropTop, false);
	if (data.length >= 44) view.setUint16(42, item.cropLeft, false);
	if (data.length >= 46) view.setUint16(44, item.cropBottom, false);
	if (data.length >= 48) view.setUint16(46, item.cropRight, false);
	if (data.length > 49) data[49] = item.audioOutputOn ? 1 : 0;
	if (data.length > 50) data[50] = item.audioOutputAuto ? 1 : 0;
	return data;
}

/**
 * Build / patch a Roou body (154 bytes fixed).
 * binary-format.md §4.20 — offsets are body-relative.
 */
function buildRouuBody(mod: RenderQueueOutputModule, orig?: Uint8Array): Uint8Array {
	const data: Uint8Array = orig ? orig.slice() : (() => {
		const d = new Uint8Array(154);
		const v = new DataView(d.buffer);
		v.setUint32(20, 0xffffffff, false); // unknown sentinel
		v.setUint16(24, 0x0100, false);     // unknown
		v.setUint16(80, 0x0001, false);     // unknown
		// "FIEL" marker at body+82
		d[82] = 0x46; d[83] = 0x49; d[84] = 0x45; d[85] = 0x4c;
		d[87] = 0x01; // unknown
		return d;
	})();

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

	if (data.length >= 4) writeFCC(data, 0, mod.formatFourCC);
	if (data.length >= 8 && mod.secondaryCodecFourCC) writeFCC(data, 4, mod.secondaryCodecFourCC);
	if (data.length >= 30 && mod.videoCodec) writeFCC(data, 26, mod.videoCodec);
	if (data.length >= 38) view.setUint16(36, mod.videoWidth ?? 0, false);
	if (data.length >= 42) view.setUint16(40, mod.videoHeight ?? 0, false);

	// audio — use direct body offsets from binary-format.md §4.20
	const hasAudio = mod.audioSampleRate !== null && mod.audioSampleRate > 0;
	if (data.length >= 108) {
		view.setFloat64(100, hasAudio ? mod.audioSampleRate! : -1.0, false);
		view.setUint16(108, hasAudio ? (mod.audioChannels ?? 0) : 0, false);
		view.setUint16(110, hasAudio ? (mod.audioSampleBytes ?? 0) : 0, false);
		view.setUint16(112, hasAudio ? 2 : 0, false);
	}

	return data;
}

/**
 * Build / patch a Ropt body.
 * binary-format.md §4.21 — variable length, XMP is preserved when patching.
 */
function buildRoptBody(mod: RenderQueueOutputModule, orig?: Uint8Array): Uint8Array {
	if (!orig) {
		// Minimal Ropt with empty XMP
		const xmp = ENCODER.encode(
			'<?xpacket begin="\xef\xbb\xbf" id="W5M0MpCehiHzreSzNTczkc9d"?>\n' +
			'<x:xmpmeta xmlns:x="adobe:ns:meta/"/>\n' +
			'<?xpacket end="w"?>',
		);
		const total = 34 + xmp.length;
		const d = new Uint8Array(total);
		const v = new DataView(d.buffer);
		if (mod.roptCodecId) writeFCC(d, 0, mod.roptCodecId);
		v.setUint16(8, total, false); // self-referential size
		if (mod.roptCodecId) writeFCC(d, 18, mod.roptCodecId);
		if (mod.roptContainerFourCC) writeFCC(d, 26, mod.roptContainerFourCC);
		v.setUint16(32, xmp.length, false);
		d.set(xmp, 34);
		return d;
	}

	// Patch: update codecId and container FourCC, preserve XMP bytes
	const data = orig.slice();
	if (data.length >= 4 && mod.roptCodecId) writeFCC(data, 0, mod.roptCodecId);
	if (data.length >= 30 && mod.roptContainerFourCC) writeFCC(data, 26, mod.roptContainerFourCC);
	return data;
}

// ── chunk builders ──────────────────────────────────────────────────────────

function buildLhd3Chunk(): RifxChunk {
	return leaf(FOURCC.LHD3, new Uint8Array(9)); // zeros = keyframeCount:0
}

function buildOuterListChunk(item: RenderQueueItem, orig?: RifxChunk): RifxChunk {
	if (orig) {
		const children = chunkChildren(orig).map((c) =>
			c.fourcc === FOURCC.LDAT
				? leaf(FOURCC.LDAT, buildOuterLdatBody(item, chunkData(c)))
				: c,
		);
		return { fourcc: orig.fourcc, kind: { type: "container", listType: FOURCC.LIST_LOWER, children } };
	}
	return container(FOURCC.LIST, FOURCC.LIST_LOWER, [
		leaf(FOURCC.LDAT, buildOuterLdatBody(item)),
	]);
}

function buildInnerListChunk(item: RenderQueueItem, orig?: RifxChunk): RifxChunk {
	if (orig) {
		const children = chunkChildren(orig).map((c) =>
			c.fourcc === FOURCC.LDAT
				? leaf(FOURCC.LDAT, buildInnerLitmLdatBody(item, chunkData(c)))
				: c,
		);
		return { fourcc: orig.fourcc, kind: { type: "container", listType: FOURCC.LIST_LOWER, children } };
	}
	return container(FOURCC.LIST, FOURCC.LIST_LOWER, [
		buildLhd3Chunk(),
		leaf(FOURCC.LDAT, buildInnerLitmLdatBody(item)),
	]);
}

function buildOutputModuleChunk(mod: RenderQueueOutputModule, orig?: RifxChunk): RifxChunk {
	if (orig) {
		const children = chunkChildren(orig).map((c) => {
			if (c.fourcc === FOURCC.ROOU) return leaf(FOURCC.ROOU, buildRouuBody(mod, chunkData(c)));
			if (c.fourcc === FOURCC.ROPT) return leaf(FOURCC.ROPT, buildRoptBody(mod, chunkData(c)));
			return c;
		});
		return { fourcc: orig.fourcc, kind: { type: "container", listType: listType(orig) ?? FOURCC.LOM, children } };
	}

	const children: RifxChunk[] = [
		leaf(FOURCC.UTF8, new Uint8Array(0)),
		leaf(FOURCC.UTF8, ENCODER.encode(mod.name)),
		leaf(FOURCC.UTF8, ENCODER.encode(mod.outputFileTemplate)),
	];
	if (mod.outputFolderPath) {
		children.push(container(FOURCC.LIST, FOURCC.ALS2, [
			leaf(FOURCC.ALAS, ENCODER.encode(JSON.stringify({ fullpath: mod.outputFolderPath }))),
		]));
	}
	children.push(leaf(FOURCC.ROOU, buildRouuBody(mod)));
	children.push(leaf(FOURCC.ROPT, buildRoptBody(mod)));
	return container(FOURCC.LIST, FOURCC.LOM, children);
}

function buildLitmChunk(item: RenderQueueItem, orig?: RifxChunk): RifxChunk {
	if (orig) {
		const origChildren = chunkChildren(orig);
		const innerList = findByListType(origChildren, FOURCC.LIST_LOWER);
		const origLoms = filterByListType(origChildren, FOURCC.LOM);

		const children = origChildren.map((c) => {
			if (c === innerList) return buildInnerListChunk(item, c);
			const idx = origLoms.indexOf(c);
			if (idx >= 0) {
				const mod = item.outputModules[idx];
				return mod ? buildOutputModuleChunk(mod, c) : c;
			}
			return c;
		});

		// Append extra output modules beyond what was in the original
		for (let i = origLoms.length; i < item.outputModules.length; i++) {
			children.push(buildOutputModuleChunk(item.outputModules[i]!));
		}

		return { fourcc: orig.fourcc, kind: { type: "container", listType: FOURCC.LITM, children } };
	}

	return container(FOURCC.LIST, FOURCC.LITM, [
		buildInnerListChunk(item),
		...item.outputModules.map((mod) => buildOutputModuleChunk(mod)),
	]);
}

// ── public API ──────────────────────────────────────────────────────────────

/**
 * Rebuild the LRdr chunk from `items`, reusing original binary bytes where possible.
 * - Existing items are patched in-place (unknown bytes preserved).
 * - Extra items in `items` are appended as new entries.
 * - Items in the original binary beyond `items.length` are dropped.
 */
function buildPatchedLRdr(orig: RifxChunk | undefined, items: RenderQueueItem[]): RifxChunk {
	const newChildren: RifxChunk[] = [];

	if (orig) {
		const children = chunkChildren(orig);
		let pairIndex = 0;

		for (let i = 0; i < children.length; i++) {
			const curr = children[i]!;
			const next = children[i + 1];

			if (
				curr.fourcc === FOURCC.LIST && listType(curr) === FOURCC.LIST_LOWER &&
				next && next.fourcc === FOURCC.LIST && listType(next) === FOURCC.LITM
			) {
				const item = items[pairIndex];
				if (item) {
					newChildren.push(buildOuterListChunk(item, curr));
					newChildren.push(buildLitmChunk(item, next));
				}
				// Items shorter than original: pair is dropped (not appended)
				pairIndex++;
				i++;
			} else {
				// Non-pair chunks (e.g. Rhed, Rout) are preserved as-is
				newChildren.push(curr);
			}
		}

		// Items beyond the original pair count are appended after all original content
		for (let i = pairIndex; i < items.length; i++) {
			newChildren.push(buildOuterListChunk(items[i]!));
			newChildren.push(buildLitmChunk(items[i]!));
		}
	} else {
		for (const item of items) {
			newChildren.push(buildOuterListChunk(item));
			newChildren.push(buildLitmChunk(item));
		}
	}

	const fourcc = orig?.fourcc ?? FOURCC.LIST;
	return { fourcc, kind: { type: "container", listType: FOURCC.LRDR, children: newChildren } };
}

/**
 * Replace the render queue in `chunks` with data from `items`.
 * If no LRdr exists, a new one is appended.
 * Returns a new top-level chunk array (original array is not mutated).
 */
export function generateRenderQueue(chunks: RifxChunk[], items: RenderQueueItem[]): RifxChunk[] {
	const idx = chunks.findIndex(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.LRDR,
	);

	const newLRdr = buildPatchedLRdr(idx >= 0 ? chunks[idx] : undefined, items);

	if (idx < 0) return [...chunks, newLRdr];
	return [...chunks.slice(0, idx), newLRdr, ...chunks.slice(idx + 1)];
}

/**
 * Find which output module chunk (LOm) corresponds to a given parsed module,
 * or undefined if it cannot be found. Helper exposed for advanced use.
 */
export function findOutputModuleChunk(litmChunk: RifxChunk, index: number): RifxChunk | undefined {
	return filterByListType(chunkChildren(litmChunk), FOURCC.LOM)[index];
}
