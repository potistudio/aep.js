import type { RenderQueueItem, RenderQueueOutputModule } from "../ast/project.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkChildren, chunkData, filterByListType, findByListType, findByType, listType } from "../rifx/chunk.js";

const DECODER = new TextDecoder("utf-8", { fatal: false });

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

// Docs: LRdr > ldat body offsets (absolute - 8-byte chunk header)
// outputEnabled at body+41, quality at body+56 (abs 64), resX at body+58, resY at body+60
function parseLRdrLdat(data: Uint8Array): Pick<RenderQueueItem, "outputEnabled" | "quality" | "resolutionX" | "resolutionY"> {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const outputEnabled = data.length > 41 ? (data[41] !== 0) : true;
	const quality = data.length >= 58 ? view.getUint16(56, false) : 3;
	const resolutionX = data.length >= 60 ? view.getUint16(58, false) : 1;
	const resolutionY = data.length >= 62 ? view.getUint16(60, false) : 1;
	return { outputEnabled, quality, resolutionX, resolutionY };
}

// Docs: Litm > LIST "list" > ldat body offsets
function parseLitmLdat(data: Uint8Array): Pick<
	RenderQueueItem,
	"useRegionOfInterest" | "videoOutputEnabled" | "resizeEnabled" | "cropEnabled" |
	"cropTop" | "cropLeft" | "cropBottom" | "cropRight" | "audioOutputOn" | "audioOutputAuto"
> {
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	// 0x38 = enabled, 0x28 = disabled
	const useRegionOfInterest = data.length >= 16 ? view.getUint32(12, false) === 0x38 : false;
	const videoOutputEnabled = data.length > 23 ? (data[23] !== 0) : true;
	const resizeEnabled = data.length > 35 ? (data[35] !== 0) : false;
	const cropEnabled = data.length > 39 ? (data[39] !== 0) : false;
	const cropTop = data.length >= 42 ? view.getUint16(40, false) : 0;
	const cropLeft = data.length >= 44 ? view.getUint16(42, false) : 0;
	const cropBottom = data.length >= 46 ? view.getUint16(44, false) : 0;
	const cropRight = data.length >= 48 ? view.getUint16(46, false) : 0;
	const audioOutputOn = data.length > 49 ? (data[49] !== 0) : true;
	const audioOutputAuto = data.length > 50 ? (data[50] !== 0) : false;
	return { useRegionOfInterest, videoOutputEnabled, resizeEnabled, cropEnabled, cropTop, cropLeft, cropBottom, cropRight, audioOutputOn, audioOutputAuto };
}

// Docs: Roou body offsets (absolute - 8-byte chunk header = body offset)
// width at body+36 (abs 44), height at body+40 (abs 48)
// sampleRate f64 at body+100 (abs 108), bitDepth u16 at body+110 (abs 118)
// channels: FIEL chunk +31
function parseRouuBody(data: Uint8Array): Pick<
	RenderQueueOutputModule,
	"formatFourCC" | "secondaryCodecFourCC" | "videoCodec" | "videoWidth" | "videoHeight" | "audioSampleRate" | "audioChannels" | "audioSampleBytes"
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

	return { formatFourCC, secondaryCodecFourCC, videoCodec, videoWidth, videoHeight, audioSampleRate, audioChannels, audioSampleBytes };
}

function parseRoptBody(data: Uint8Array): Pick<RenderQueueOutputModule, "roptCodecId" | "roptContainerFourCC"> {
	const roptCodecId = data.length >= 4 ? (fourccAt(data, 0) ?? null) : null;
	const roptContainerFourCC = data.length >= 30 ? (fourccAt(data, 26) ?? null) : null;
	return { roptCodecId, roptContainerFourCC };
}

function parseOutputModule(chunk: RifxChunk): RenderQueueOutputModule {
	const children = chunkChildren(chunk);

	const utf8s = children.filter((c) => c.fourcc === FOURCC.UTF8);
	// UTF8 order: {} (empty), output module name, file template
	const name = utf8s[1] ? DECODER.decode(chunkData(utf8s[1])) : "";
	const outputFileTemplate = utf8s[2] ? DECODER.decode(chunkData(utf8s[2])) : "";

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
	const roouFields = roou ? parseRouuBody(chunkData(roou)) : {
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

export function parseRenderQueue(rifxChunks: RifxChunk[]): RenderQueueItem[] {
	const lrdr = rifxChunks.find(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.LRDR,
	);
	if (!lrdr) return [];

	const children = chunkChildren(lrdr);
	const items: RenderQueueItem[] = [];

	for (let i = 0; i < children.length - 1; i++) {
		const curr = children[i];
		const next = children[i + 1];
		if (!curr || !next) continue;

		if (
			curr.fourcc === FOURCC.LIST &&
			listType(curr) === FOURCC.LIST_LOWER &&
			next.fourcc === FOURCC.LIST &&
			listType(next) === FOURCC.LITM
		) {
			const ldat = findByType(chunkChildren(curr), FOURCC.LDAT);
			if (!ldat) { i++; continue; }

			const ldatData = chunkData(ldat);
			if (ldatData.length < 12) { i++; continue; }

			const view = new DataView(ldatData.buffer, ldatData.byteOffset, ldatData.byteLength);
			const compId = view.getUint32(8, false);
			const lrdrLdatFields = parseLRdrLdat(ldatData);

			// Litm's inner LIST "list" ldat has video/audio/crop output settings
			const litmInnerList = findByListType(chunkChildren(next), FOURCC.LIST_LOWER);
			const litmInnerLdat = litmInnerList ? findByType(chunkChildren(litmInnerList), FOURCC.LDAT) : null;
			const litmLdatFields = litmInnerLdat
				? parseLitmLdat(chunkData(litmInnerLdat))
				: {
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

			const outputModules = filterByListType(chunkChildren(next), FOURCC.LOM).map(parseOutputModule);

			items.push({ compId, ...lrdrLdatFields, ...litmLdatFields, outputModules });
			i++;
		}
	}

	return items;
}
