import type { RenderQueueItem, RenderQueueOutputModule } from "../ast/project.js";
import {
	OUTER_LDAT_STRIDE,
	collectLitmSlots,
	findOuterRenderSettingsList,
	readOuterLdatStride,
} from "../build/renderqueue.js";
import {
	writeOuterCustomTimeRange,
	clearOuterCustomTimeRange,
	writeOuterTimeSpanType,
} from "../build/timespan.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, findByType, listType } from "../rifx/chunk.js";

const ENCODER = new TextEncoder();

/** Default Rout entry body (20 bytes); byte0 overwritten as last-item flag. */
const ROUT_ENTRY_TEMPLATE = Uint8Array.from([
	0x00, 0x00, 0x00, 0x11, 0x80, 0x00, 0x00, 0x11, 0xa0, 0x00, 0x00, 0x7b, 0x80, 0x00, 0x00, 0x11, 0xa0, 0x00, 0x00,
	0x88,
]);

const DEFAULT_RHED = Uint8Array.from([
	0x00, 0x01, 0x00, 0x02, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x3c, 0x07, 0x7c, 0x00, 0x00, 0x00,
	0x01,
]);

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

function writeCString(buf: Uint8Array, offset: number, text: string, maxLen: number): void {
	const encoded = ENCODER.encode(text);
	const n = Math.min(encoded.length, maxLen - 1);
	buf.set(encoded.subarray(0, n), offset);
	buf[offset + n] = 0;
	// Do not zero past the terminator — outer ldat has binary fields after the name pad.
}

// ── binary builders ─────────────────────────────────────────────────────────

function buildRoutBody(itemCount: number, orig?: Uint8Array): Uint8Array {
	const body = new Uint8Array(4 + 20 * itemCount);
	const view = new DataView(body.buffer);
	view.setUint32(0, 5 * itemCount, false);

	const origCount = orig && orig.length >= 4 ? Math.floor((orig.length - 4) / 20) : 0;
	for (let i = 0; i < itemCount; i++) {
		const dest = 4 + i * 20;
		if (i < origCount && orig) {
			body.set(orig.subarray(4 + i * 20, 4 + (i + 1) * 20), dest);
		} else {
			body.set(ROUT_ENTRY_TEMPLATE, dest);
		}
		body[dest] = i === itemCount - 1 ? 0x40 : 0x00;
	}
	return body;
}

function buildOuterLhd3(itemCount: number, stride: number, orig?: Uint8Array): Uint8Array {
	const data = orig && orig.length >= 52 ? orig.slice() : new Uint8Array(52);
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	view.setUint32(0, 0x00d00bee, false);
	view.setUint32(8, itemCount, false);
	view.setUint32(12, Math.max(itemCount, 1), false);
	view.setUint32(16, stride, false);
	view.setUint32(20, 1, false);
	view.setUint32(24, Math.max(itemCount, 1), false);
	view.setUint32(28, Math.max(itemCount, 1), false);
	return data;
}

/**
 * Outer Render Settings record (2246 bytes).
 * docs/RenderQueue.md — custom times@20, fps@44, quality@56, res@58/60, name@90,
 * timeSpan type @2149 / flag @2141 (u16 @16 is NOT the Time Span type).
 */
function buildOuterLdatRecord(
	item: RenderQueueItem,
	orig?: Uint8Array,
	stride = OUTER_LDAT_STRIDE,
	frameRateHint = 30,
): Uint8Array {
	const data: Uint8Array = orig && orig.length >= stride
		? orig.slice(0, stride)
		: (() => {
				const d = new Uint8Array(stride);
				const v = new DataView(d.buffer);
				v.setUint32(0, 0x00010000, false);
				v.setUint16(16, 3, false); // observed on RQ items; not Time Span type
				v.setUint16(44, 30, false);
				d[2149] = 1; // Work Area Only default
				return d;
			})();

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	view.setUint32(8, item.compId, false);

	const effectiveType =
		item.timeSpanType === "custom" ||
		(item.timeSpanStart !== null && item.timeSpanDuration !== null)
			? "custom"
			: item.timeSpanType;

	// Do NOT write u16 @16 — AE leaves it at 3 for both Work Area and Custom (Queue-Custom 実測).
	writeOuterTimeSpanType(data, effectiveType);

	const fps = data.length >= 46 ? view.getUint16(44, false) || frameRateHint : frameRateHint;
	if (effectiveType === "custom" && item.timeSpanStart !== null && item.timeSpanDuration !== null) {
		writeOuterCustomTimeRange(data, item.timeSpanStart, item.timeSpanDuration, fps);
	} else {
		clearOuterCustomTimeRange(data);
	}

	if (data.length > 41) data[41] = item.outputEnabled ? 1 : 0;
	if (data.length >= 62) {
		view.setUint16(56, item.quality, false);
		view.setUint16(58, item.resolutionX, false);
		view.setUint16(60, item.resolutionY, false);
	}
	if (data.length > 90) {
		writeCString(data, 90, item.renderSettingsName || "Best Settings", 128);
	}
	return data;
}

/**
 * Inner LItm list ldat (128 bytes) — video/audio/crop.
 */
function buildInnerLitmLdatBody(item: RenderQueueItem, orig?: Uint8Array): Uint8Array {
	const data = orig && orig.length >= 128
		? orig.slice()
		: (() => {
				const d = new Uint8Array(128);
				const v = new DataView(d.buffer);
				v.setUint32(0, 0x00050000, false);
				v.setUint32(4, 0x00000008, false);
				v.setUint32(12, 0x00000001, false);
				d[23] = 0x01;
				d[41] = 0x01;
				d[47] = 0x01;
				d.fill(0xff, 56, 88);
				d[91] = 0x02;
				d[92] = 0x01;
				d[93] = 0x01;
				return d;
			})();

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

	if (data.length >= 16) {
		if (item.useRegionOfInterest) {
			view.setUint32(12, 0x38, false);
		} else if (!orig) {
			view.setUint32(12, 0x28, false);
		} else if (view.getUint32(12, false) === 0x38) {
			view.setUint32(12, 0x28, false);
		}
	}

	if (data.length > 23) data[23] = item.videoOutputEnabled ? 1 : 0;
	if (data.length > 35) data[35] = item.resizeEnabled ? 1 : 0;
	if (data.length > 39) data[39] = item.cropEnabled ? 1 : 0;
	if (item.cropEnabled || orig) {
		if (data.length >= 42) view.setUint16(40, item.cropTop, false);
		if (data.length >= 44) view.setUint16(42, item.cropLeft, false);
		if (data.length >= 46) view.setUint16(44, item.cropBottom, false);
		if (data.length >= 48) view.setUint16(46, item.cropRight, false);
	}
	if (data.length > 49) data[49] = item.audioOutputOn ? 1 : 0;
	if (data.length > 50) data[50] = item.audioOutputAuto ? 1 : 0;

	return data;
}

function buildRouuBody(mod: RenderQueueOutputModule, orig?: Uint8Array): Uint8Array {
	const data: Uint8Array = orig
		? orig.slice()
		: (() => {
				const d = new Uint8Array(154);
				const v = new DataView(d.buffer);
				v.setUint32(20, 0xffffffff, false);
				v.setUint16(24, 0x0100, false);
				v.setUint16(80, 0x0001, false);
				d[82] = 0x46;
				d[83] = 0x49;
				d[84] = 0x45;
				d[85] = 0x4c;
				d[87] = 0x01;
				return d;
			})();

	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

	if (data.length >= 4) writeFCC(data, 0, mod.formatFourCC);
	if (data.length >= 8 && mod.secondaryCodecFourCC) writeFCC(data, 4, mod.secondaryCodecFourCC);
	if (data.length >= 30 && mod.videoCodec) writeFCC(data, 26, mod.videoCodec);
	if (data.length >= 38) view.setUint16(36, mod.videoWidth ?? 0, false);
	if (data.length >= 42) view.setUint16(40, mod.videoHeight ?? 0, false);

	const hasAudio = mod.audioSampleRate !== null && mod.audioSampleRate > 0;
	if (data.length >= 116) {
		view.setFloat64(100, hasAudio ? mod.audioSampleRate! : -1.0, false);
		view.setUint16(108, hasAudio ? (mod.audioChannels ?? 0) : 0, false);
		view.setUint16(110, hasAudio ? (mod.audioSampleBytes ?? 0) : 0, false);
		view.setUint16(112, hasAudio ? 2 : 0, false);
	}
	// FIEL+31 channels
	for (let i = 0; i <= data.length - 4; i++) {
		if (data[i] === 0x46 && data[i + 1] === 0x49 && data[i + 2] === 0x45 && data[i + 3] === 0x4c) {
			if (data.length > i + 31) data[i + 31] = hasAudio ? (mod.audioChannels ?? 0) : 0;
			break;
		}
	}

	return data;
}

function buildRoptBody(mod: RenderQueueOutputModule, orig?: Uint8Array): Uint8Array {
	if (!orig) {
		const xmp = ENCODER.encode(
			'<?xpacket begin="\xef\xbb\xbf" id="W5M0MpCehiHzreSzNTczkc9d"?>\n' +
				'<x:xmpmeta xmlns:x="adobe:ns:meta/"/>\n' +
				'<?xpacket end="w"?>',
		);
		const total = 34 + xmp.length;
		const d = new Uint8Array(total);
		const v = new DataView(d.buffer);
		if (mod.roptCodecId) writeFCC(d, 0, mod.roptCodecId);
		v.setUint16(8, total, false);
		if (mod.roptCodecId) writeFCC(d, 18, mod.roptCodecId);
		if (mod.roptContainerFourCC) writeFCC(d, 26, mod.roptContainerFourCC);
		v.setUint16(32, xmp.length, false);
		d.set(xmp, 34);
		return d;
	}

	const data = orig.slice();
	if (data.length >= 4 && mod.roptCodecId) writeFCC(data, 0, mod.roptCodecId);
	if (data.length >= 30 && mod.roptContainerFourCC) writeFCC(data, 26, mod.roptContainerFourCC);
	return data;
}

// ── chunk builders ──────────────────────────────────────────────────────────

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
		leaf(FOURCC.LHD3, new Uint8Array(52)),
		leaf(FOURCC.LDAT, buildInnerLitmLdatBody(item)),
	]);
}

function buildOutputModuleChunk(mod: RenderQueueOutputModule, orig?: RifxChunk): RifxChunk {
	if (orig) {
		let utf8i = 0;
		const children = chunkChildren(orig).map((c) => {
			if (c.fourcc === FOURCC.ROOU) return leaf(FOURCC.ROOU, buildRouuBody(mod, chunkData(c)));
			if (c.fourcc === FOURCC.ROPT) return leaf(FOURCC.ROPT, buildRoptBody(mod, chunkData(c)));
			if (c.fourcc === FOURCC.UTF8) {
				const idx = utf8i++;
				if (idx === 1) return leaf(FOURCC.UTF8, ENCODER.encode(mod.name));
				if (idx === 2) {
					// Preserve empty template leaf as-is (AE uses 0-length Utf8).
					if (!mod.outputFileTemplate) return c;
					return leaf(FOURCC.UTF8, ENCODER.encode(mod.outputFileTemplate));
				}
			}
			return c;
		});
		return { fourcc: orig.fourcc, kind: { type: "container", listType: listType(orig) ?? FOURCC.LOM, children } };
	}

	const children: RifxChunk[] = [
		leaf(FOURCC.ROOU, buildRouuBody(mod)),
		leaf(FOURCC.ROPT, buildRoptBody(mod)),
		leaf("hdrm", Uint8Array.of(0x01)),
		leaf(FOURCC.UTF8, ENCODER.encode("{}")),
		leaf(FOURCC.UTF8, ENCODER.encode(mod.name)),
		leaf(FOURCC.UTF8, ENCODER.encode(mod.outputFileTemplate)),
	];
	if (mod.outputFolderPath) {
		children.push(
			container(FOURCC.LIST, FOURCC.ALS2, [
				leaf(FOURCC.ALAS, ENCODER.encode(JSON.stringify({ fullpath: mod.outputFolderPath }))),
			]),
		);
	}
	return container(FOURCC.LIST, FOURCC.LOM, children);
}

function buildOuterListChunk(items: RenderQueueItem[], orig?: RifxChunk, frameRateHint = 30): RifxChunk {
	const origChildren = orig ? chunkChildren(orig) : [];
	const origLhd3 = findByType(origChildren, FOURCC.LHD3);
	const origLdat = findByType(origChildren, FOURCC.LDAT);
	const origLdatData = origLdat ? chunkData(origLdat) : new Uint8Array(0);
	const stride = readOuterLdatStride(
		origLhd3 ? chunkData(origLhd3) : undefined,
		origLdatData.length,
		Math.max(items.length, 1),
	);

	const lhd3 = leaf(FOURCC.LHD3, buildOuterLhd3(items.length, stride, origLhd3 ? chunkData(origLhd3) : undefined));

	if (items.length === 0) {
		return container(FOURCC.LIST, FOURCC.LIST_LOWER, [lhd3]);
	}

	const records = items.map((item, i) => {
		const origRecord =
			origLdatData.length >= (i + 1) * stride ? origLdatData.subarray(i * stride, (i + 1) * stride) : undefined;
		// Clone first record as template when appending beyond original
		const template =
			origRecord ??
			(origLdatData.length >= stride ? origLdatData.subarray(0, stride) : undefined);
		return buildOuterLdatRecord(item, template, stride, frameRateHint);
	});

	const ldatBody = new Uint8Array(stride * items.length);
	for (let i = 0; i < records.length; i++) {
		ldatBody.set(records[i]!, i * stride);
	}

	return container(FOURCC.LIST, FOURCC.LIST_LOWER, [lhd3, leaf(FOURCC.LDAT, ldatBody)]);
}

function buildLitmChunk(items: RenderQueueItem[], orig?: RifxChunk): RifxChunk {
	const origSlots = orig ? collectLitmSlots(orig) : [];
	const children: RifxChunk[] = [];

	for (let i = 0; i < items.length; i++) {
		const item = items[i]!;
		const origSlot = origSlots[i];
		// When appending, reuse slot 0 binaries as template for OM (keeps Ropt XML)
		const templateSlot = origSlot ?? origSlots[0];

		children.push(buildInnerListChunk(item, origSlot?.listChunk ?? templateSlot?.listChunk));

		const mods = item.outputModules.length > 0 ? item.outputModules : [];
		const origLoms = origSlot?.lomChunks ?? templateSlot?.lomChunks ?? [];

		if (mods.length === 0 && origLoms.length > 0) {
			// Keep at least one OM from template if item omitted modules
			children.push(buildOutputModuleChunk(
				{
					name: "",
					outputFileTemplate: "",
					outputFolderPath: null,
					formatFourCC: "FXTC",
					secondaryCodecFourCC: "FXTC",
					videoCodec: "H264",
					videoWidth: null,
					videoHeight: null,
					audioSampleRate: null,
					audioChannels: null,
					audioSampleBytes: null,
					roptCodecId: "H264",
					roptContainerFourCC: "avc1",
				},
				origLoms[0],
			));
		} else {
			for (let j = 0; j < mods.length; j++) {
				children.push(buildOutputModuleChunk(mods[j]!, origLoms[j] ?? origLoms[0]));
			}
		}
	}

	return container(FOURCC.LIST, FOURCC.LITM, children);
}

function readFrameRateHintFromOuter(outer: RifxChunk | undefined): number {
	if (!outer) return 30;
	const ldat = findByType(chunkChildren(outer), FOURCC.LDAT);
	if (!ldat) return 30;
	const data = chunkData(ldat);
	if (data.length < 46) return 30;
	const fps = new DataView(data.buffer, data.byteOffset, data.byteLength).getUint16(44, false);
	return fps > 0 ? fps : 30;
}

/**
 * Rebuild LRdr from `items`, preserving Rhed / LsIf / unknown siblings.
 * Outer list + LItm are rewritten to match the single-list / single-LItm layout.
 */
function buildPatchedLRdr(orig: RifxChunk | undefined, items: RenderQueueItem[]): RifxChunk {
	if (!orig) {
		return container(FOURCC.LIST, FOURCC.LRDR, [
			leaf(FOURCC.RHED, DEFAULT_RHED.slice()),
			leaf(FOURCC.ROUT, buildRoutBody(items.length)),
			buildOuterListChunk(items),
			buildLitmChunk(items),
		]);
	}

	const origChildren = chunkChildren(orig);
	const origOuter = findOuterRenderSettingsList(origChildren);
	const origLitm = origChildren.find((c) => c.fourcc === FOURCC.LIST && listType(c) === FOURCC.LITM);
	const fps = readFrameRateHintFromOuter(origOuter);
	const newChildren: RifxChunk[] = [];
	let wroteOuter = false;
	let wroteLitm = false;
	let wroteRout = false;

	for (const c of origChildren) {
		if (c.fourcc === FOURCC.ROUT) {
			newChildren.push(leaf(FOURCC.ROUT, buildRoutBody(items.length, chunkData(c))));
			wroteRout = true;
			continue;
		}
		if (c === origOuter) {
			newChildren.push(buildOuterListChunk(items, c, fps));
			wroteOuter = true;
			continue;
		}
		if (c === origLitm) {
			newChildren.push(buildLitmChunk(items, c));
			wroteLitm = true;
			continue;
		}
		newChildren.push(c);
	}

	if (!wroteRout) {
		const rhedIdx = newChildren.findIndex((c) => c.fourcc === FOURCC.RHED);
		newChildren.splice(rhedIdx + 1, 0, leaf(FOURCC.ROUT, buildRoutBody(items.length)));
	}
	if (!wroteOuter) newChildren.push(buildOuterListChunk(items, origOuter, fps));
	if (!wroteLitm) newChildren.push(buildLitmChunk(items, origLitm));

	return { fourcc: orig.fourcc, kind: { type: "container", listType: FOURCC.LRDR, children: newChildren } };
}

/**
 * Replace the render queue in `chunks` with data from `items`.
 */
export function generateRenderQueue(chunks: RifxChunk[], items: RenderQueueItem[]): RifxChunk[] {
	const idx = chunks.findIndex(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.LRDR,
	);

	const newLRdr = buildPatchedLRdr(idx >= 0 ? chunks[idx] : undefined, items);

	if (idx < 0) return [...chunks, newLRdr];
	return [...chunks.slice(0, idx), newLRdr, ...chunks.slice(idx + 1)];
}

/** @deprecated Prefer collectLitmSlots; kept for callers that index LOm directly. */
export function findOutputModuleChunk(litmChunk: RifxChunk, index: number): RifxChunk | undefined {
	const slots = collectLitmSlots(litmChunk);
	let n = 0;
	for (const slot of slots) {
		for (const lom of slot.lomChunks) {
			if (n === index) return lom;
			n++;
		}
	}
	return undefined;
}
