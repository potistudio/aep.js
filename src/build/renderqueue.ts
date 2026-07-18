import type { RenderQueueItem, RenderQueueOutputModule } from "../ast/project.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, findByListType, findByType, listType } from "../rifx/chunk.js";
import { parseOuterCustomTimeRange, readOuterTimeSpanType } from "./timespan.js";

/** Outer Render Settings ldat record size (docs/RenderQueue.md). */
export const OUTER_LDAT_STRIDE = 0x8c6; // 2246

const DECODER = new TextDecoder("utf-8", { fatal: false });

export interface LitmSlot {
	listChunk: RifxChunk;
	lomChunks: RifxChunk[];
}

function findFIEL(data: Uint8Array): number | null {
	for (let i = 0; i <= data.length - 4; i++) {
		if (data[i] === 0x46 && data[i + 1] === 0x49 && data[i + 2] === 0x45 && data[i + 3] === 0x4c) return i;
	}
	return null;
}

function fourccAt(data: Uint8Array, offset: number): string | null {
	if (data.length < offset + 4) return null;
	return String.fromCharCode(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0, data[offset + 3] ?? 0);
}

function readCString(data: Uint8Array, offset: number): string {
	if (offset >= data.length) return "";
	let end = offset;
	while (end < data.length && data[end] !== 0) end++;
	return DECODER.decode(data.subarray(offset, end));
}

/** LRdr 直下の Render Settings 用 LIST "list"（LItm 内ではない）。 */
export function findOuterRenderSettingsList(lrdrChildren: RifxChunk[]): RifxChunk | undefined {
	return lrdrChildren.find((c) => c.fourcc === FOURCC.LIST && listType(c) === FOURCC.LIST_LOWER);
}

/** LItm 内の (list, LOm*) スロットを順に収集。 */
export function collectLitmSlots(litm: RifxChunk): LitmSlot[] {
	const slots: LitmSlot[] = [];
	let current: LitmSlot | null = null;
	for (const c of chunkChildren(litm)) {
		if (c.fourcc === FOURCC.LIST && listType(c) === FOURCC.LIST_LOWER) {
			current = { listChunk: c, lomChunks: [] };
			slots.push(current);
		} else if (current && c.fourcc === FOURCC.LIST && listType(c) === FOURCC.LOM) {
			current.lomChunks.push(c);
		}
	}
	return slots;
}

export function readOuterLdatStride(lhd3: Uint8Array | undefined, ldatLength: number, slotCount: number): number {
	if (lhd3 && lhd3.length >= 20) {
		const stride = new DataView(lhd3.buffer, lhd3.byteOffset, lhd3.byteLength).getUint32(16, false);
		if (stride > 0) return stride;
	}
	if (slotCount > 0 && ldatLength > 0 && ldatLength % slotCount === 0) {
		return ldatLength / slotCount;
	}
	return OUTER_LDAT_STRIDE;
}

/** Outer ldat 1 レコード — Render Settings (compId / quality / res / プリセット名 / timeSpan). */
function parseOuterRecord(data: Uint8Array): Pick<
	RenderQueueItem,
	| "compId"
	| "renderSettingsName"
	| "outputEnabled"
	| "quality"
	| "resolutionX"
	| "resolutionY"
	| "timeSpanType"
	| "timeSpanStart"
	| "timeSpanDuration"
> & { frameRateHint: number } {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const compId = data.length >= 12 ? view.getUint32(8, false) : 0;
	const timeSpanType = readOuterTimeSpanType(data);
	const frameRateHint = data.length >= 46 ? view.getUint16(44, false) || 30 : 30;
	const outputEnabled = data.length > 41 ? data[41] !== 0 : true;
	const quality = data.length >= 58 ? view.getUint16(56, false) : 3;
	const resolutionX = data.length >= 60 ? view.getUint16(58, false) : 1;
	const resolutionY = data.length >= 62 ? view.getUint16(60, false) : 1;
	const renderSettingsName = data.length > 90 ? readCString(data, 90) : "";
	const range = timeSpanType === "custom" ? parseOuterCustomTimeRange(data) : null;
	return {
		compId,
		renderSettingsName,
		outputEnabled,
		quality,
		resolutionX,
		resolutionY,
		timeSpanType,
		timeSpanStart: range?.start ?? null,
		timeSpanDuration: range?.duration ?? null,
		frameRateHint,
	};
}

/** Inner LItm > list > ldat — video / audio / crop（Time Span は outer 側）. */
function parseInnerLdat(data: Uint8Array): Pick<
	RenderQueueItem,
	| "useRegionOfInterest"
	| "videoOutputEnabled"
	| "resizeEnabled"
	| "cropEnabled"
	| "cropTop"
	| "cropLeft"
	| "cropBottom"
	| "cropRight"
	| "audioOutputOn"
	| "audioOutputAuto"
> {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const useRegionOfInterest = data.length >= 16 ? view.getUint32(12, false) === 0x38 : false;
	const videoOutputEnabled = data.length > 23 ? data[23] !== 0 : true;
	const resizeEnabled = data.length > 35 ? data[35] !== 0 : false;
	const cropEnabled = data.length > 39 ? data[39] !== 0 : false;
	const cropTop = data.length >= 42 ? view.getUint16(40, false) : 0;
	const cropLeft = data.length >= 44 ? view.getUint16(42, false) : 0;
	const cropBottom = data.length >= 46 ? view.getUint16(44, false) : 0;
	const cropRight = data.length >= 48 ? view.getUint16(46, false) : 0;
	const audioOutputOn = data.length > 49 ? data[49] !== 0 : true;
	const audioOutputAuto = data.length > 50 ? data[50] !== 0 : false;

	return {
		useRegionOfInterest,
		videoOutputEnabled,
		resizeEnabled,
		cropEnabled,
		cropTop,
		cropLeft,
		cropBottom,
		cropRight,
		audioOutputOn,
		audioOutputAuto,
	};
}

function parseRouuBody(data: Uint8Array): Pick<
	RenderQueueOutputModule,
	| "formatFourCC"
	| "secondaryCodecFourCC"
	| "videoCodec"
	| "videoWidth"
	| "videoHeight"
	| "audioSampleRate"
	| "audioChannels"
	| "audioSampleBytes"
> {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);

	const formatFourCC = fourccAt(data, 0) ?? "";
	const secondaryCodecFourCC = data.length >= 8 ? (fourccAt(data, 4) ?? null) : null;
	const videoCodec = data.length >= 30 ? (fourccAt(data, 26) ?? null) : null;
	const videoWidth = data.length >= 38 ? view.getUint16(36, false) || null : null;
	const videoHeight = data.length >= 42 ? view.getUint16(40, false) || null : null;

	let audioSampleRate: number | null = null;
	let audioChannels: number | null = null;
	let audioSampleBytes: number | null = null;
	if (data.length >= 116) {
		const sr = view.getFloat64(100, false);
		if (sr > 0) {
			audioSampleRate = sr;
			const sb = view.getUint16(110, false);
			audioSampleBytes = sb > 0 && sb !== 0xffff ? sb : null;
		}
	}

	const fielPos = findFIEL(data);
	if (fielPos !== null && data.length > fielPos + 31) {
		const ch = data[fielPos + 31] ?? 0;
		audioChannels = ch > 0 ? ch : null;
	}

	return {
		formatFourCC,
		secondaryCodecFourCC,
		videoCodec,
		videoWidth,
		videoHeight,
		audioSampleRate,
		audioChannels,
		audioSampleBytes,
	};
}

function parseRoptBody(data: Uint8Array): Pick<RenderQueueOutputModule, "roptCodecId" | "roptContainerFourCC"> {
	const roptCodecId = data.length >= 4 ? (fourccAt(data, 0) ?? null) : null;
	const roptContainerFourCC = data.length >= 30 ? (fourccAt(data, 26) ?? null) : null;
	return { roptCodecId, roptContainerFourCC };
}

function parseOutputModule(chunk: RifxChunk): RenderQueueOutputModule {
	const children = chunkChildren(chunk);
	const utf8s = children.filter((c) => c.fourcc === FOURCC.UTF8);

	// Prefer: skip "{}" / empty, then name, then template.
	const meaningful = utf8s.map((c) => DECODER.decode(chunkData(c)));
	let name = "";
	let outputFileTemplate = "";
	if (meaningful.length >= 3 && meaningful[0] === "{}") {
		name = meaningful[1] ?? "";
		outputFileTemplate = meaningful[2] ?? "";
	} else {
		const named = meaningful.filter((s) => s.length > 0 && s !== "{}");
		name = named[0] ?? meaningful[1] ?? "";
		outputFileTemplate = named[1] ?? meaningful[2] ?? "";
	}

	let outputFolderPath: string | null = null;
	const als2 = findByListType(children, FOURCC.ALS2);
	if (als2) {
		const alas = findByType(chunkChildren(als2), FOURCC.ALAS);
		if (alas) {
			try {
				const json = JSON.parse(DECODER.decode(chunkData(alas)));
				outputFolderPath = typeof json.fullpath === "string" ? json.fullpath : null;
			} catch {
				// ignore malformed JSON
			}
		}
	}

	const roou = findByType(children, FOURCC.ROOU);
	const roouFields = roou
		? parseRouuBody(chunkData(roou))
		: {
				formatFourCC: "",
				secondaryCodecFourCC: null,
				videoCodec: null,
				videoWidth: null,
				videoHeight: null,
				audioSampleRate: null,
				audioChannels: null,
				audioSampleBytes: null,
			};

	const ropt = findByType(children, FOURCC.ROPT);
	const roptFields = ropt ? parseRoptBody(chunkData(ropt)) : { roptCodecId: null, roptContainerFourCC: null };

	return { name, outputFileTemplate, outputFolderPath, ...roouFields, ...roptFields };
}

const EMPTY_INNER: ReturnType<typeof parseInnerLdat> = {
	useRegionOfInterest: false,
	videoOutputEnabled: true,
	resizeEnabled: false,
	cropEnabled: false,
	cropTop: 0,
	cropLeft: 0,
	cropBottom: 0,
	cropRight: 0,
	audioOutputOn: true,
	audioOutputAuto: false,
};

/**
 * Parse render queue.
 *
 * Structure (docs/RenderQueue.md):
 *   LRdr > Rhed, Rout, list(outer RS), LItm( (list,LOm*)×N ), LsIf
 */
export function parseRenderQueue(rifxChunks: RifxChunk[]): RenderQueueItem[] {
	const lrdr = rifxChunks.find(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.LRDR,
	);
	if (!lrdr) return [];

	const lrdrChildren = chunkChildren(lrdr);
	const outerList = findOuterRenderSettingsList(lrdrChildren);
	const litm = findByListType(lrdrChildren, FOURCC.LITM);
	if (!litm) return [];

	const slots = collectLitmSlots(litm);
	if (slots.length === 0) return [];

	const outerLhd3 = outerList ? findByType(chunkChildren(outerList), FOURCC.LHD3) : undefined;
	const outerLdatChunk = outerList ? findByType(chunkChildren(outerList), FOURCC.LDAT) : undefined;
	const outerLdat = outerLdatChunk ? chunkData(outerLdatChunk) : new Uint8Array(0);
	const stride = readOuterLdatStride(
		outerLhd3 ? chunkData(outerLhd3) : undefined,
		outerLdat.length,
		slots.length,
	);

	const items: RenderQueueItem[] = [];
	for (let i = 0; i < slots.length; i++) {
		const slot = slots[i]!;
		const recordOff = i * stride;
		const record =
			outerLdat.length >= recordOff + stride
				? outerLdat.subarray(recordOff, recordOff + stride)
				: outerLdat.length > recordOff
					? outerLdat.subarray(recordOff)
					: new Uint8Array(0);

		const outerParsed =
			record.length >= 12
				? parseOuterRecord(record)
				: {
						compId: 0,
						renderSettingsName: "",
						outputEnabled: true,
						quality: 3,
						resolutionX: 1,
						resolutionY: 1,
						timeSpanType: "workArea" as const,
						timeSpanStart: null,
						timeSpanDuration: null,
						frameRateHint: 30,
					};

		const { frameRateHint: _fps, ...outerFields } = outerParsed;
		void _fps;

		const innerLdat = findByType(chunkChildren(slot.listChunk), FOURCC.LDAT);
		const innerFields = innerLdat ? parseInnerLdat(chunkData(innerLdat)) : EMPTY_INNER;
		const outputModules = slot.lomChunks.map(parseOutputModule);

		items.push({ ...outerFields, ...innerFields, outputModules });
	}

	return items;
}
