import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

const DECODER = new TextDecoder("utf-8", { fatal: false });

export interface LdtaData {
	layerId: number;
	quality: number;
	stretchDividend: number;
	startTime: number;
	inPoint: number;
	outPoint: number;
	samplingQuality: boolean;
	environmentLayer: boolean;
	frameBlendingType: boolean;
	guideLayer: boolean;
	nullLayer: boolean;
	cameraOrPoiAutoOrient: boolean;
	soloEnabled: boolean;
	threeDLayer: boolean;
	adjustmentLayer: boolean;
	autoOrientAlongPath: boolean;
	collapseTransformation: boolean;
	shy: boolean;
	locked: boolean;
	frameBlending: boolean;
	motionBlur: boolean;
	effectsActive: boolean;
	audioEnabled: boolean;
	enabled: boolean;
	sourceId: number;
	label: number;
	layerName: string;
	blendingMode: number;
}

export function parseLdta(data: Uint8Array): LdtaData {
	if (data.length < 64) {
		throw AepError.chunkParse(FOURCC.LDTA, `ldta too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: u32 layerId
	const layerId = r.u32(0);
	// offset 4: u16 quality
	const quality = r.u16(4);
	// offset 6: skip(2)
	// offset 8: s32 stretchDividend
	const stretchDividend = r.i32(8);
	// offset 12: s32 startTimeDividend
	const startTimeDividend = r.i32(12);
	// offset 16: u32 startTimeDivisor
	const startTimeDivisor = r.u32(16);
	// offset 20: s32 inPointDividend
	const inPointDividend = r.i32(20);
	// offset 24: u32 inPointDivisor
	const inPointDivisor = r.u32(24);
	// offset 28: s32 outPointDividend
	const outPointDividend = r.i32(28);
	// offset 32: u32 outPointDivisor
	const outPointDivisor = r.u32(32);

	const startTime = startTimeDivisor > 0 ? startTimeDividend / startTimeDivisor : 0.0;
	const inPointRaw = inPointDivisor > 0 ? inPointDividend / inPointDivisor : 0.0;
	const outPointRaw = outPointDivisor > 0 ? outPointDividend / outPointDivisor : 0.0;
	// In/out points are relative to startTime in binary.
	const inPoint = startTime + inPointRaw;
	const outPoint = startTime + outPointRaw;

	// offset 36: skip(1)
	// offset 37: fb1
	const fb1 = r.u8(37);
	const samplingQuality = (fb1 & 0x40) !== 0;
	const environmentLayer = (fb1 & 0x20) !== 0;
	const frameBlendingType = (fb1 & 0x04) !== 0;
	const guideLayer = (fb1 & 0x02) !== 0;

	// offset 38: fb2
	const fb2 = r.u8(38);
	const nullLayer = (fb2 & 0x80) !== 0;
	const cameraOrPoiAutoOrient = (fb2 & 0x20) !== 0;
	const soloEnabled = (fb2 & 0x08) !== 0;
	const threeDLayer = (fb2 & 0x04) !== 0;
	const adjustmentLayer = (fb2 & 0x02) !== 0;
	const autoOrientAlongPath = (fb2 & 0x01) !== 0;

	// offset 39: fb3
	const fb3 = r.u8(39);
	const collapseTransformation = (fb3 & 0x80) !== 0;
	const shy = (fb3 & 0x40) !== 0;
	const locked = (fb3 & 0x20) !== 0;
	const frameBlending = (fb3 & 0x10) !== 0;
	const motionBlur = (fb3 & 0x08) !== 0;
	const effectsActive = (fb3 & 0x04) !== 0;
	const audioEnabled = (fb3 & 0x02) !== 0;
	const enabled = (fb3 & 0x01) !== 0;

	// offset 40: u32 sourceId
	const sourceId = r.u32(40);
	// offset 44: skip(17)
	// offset 61: u8 label
	const label = r.u8(61);
	// offset 62: skip(2)
	// offset 64: 32-byte fixed string layerName
	let layerName = "";
	if (data.length >= 96) {
		const nameBytes = data.subarray(64, 96);
		const nullIdx = nameBytes.indexOf(0);
		const nameEnd = nullIdx >= 0 ? nullIdx : 32;
		layerName = DECODER.decode(nameBytes.subarray(0, nameEnd));
	}
	// offset 96: skip(3)
	// offset 99: u8 blendingMode
	const blendingMode = data.length >= 100 ? r.u8(99) : 0;

	return {
		layerId,
		quality,
		stretchDividend,
		startTime,
		inPoint,
		outPoint,
		samplingQuality,
		environmentLayer,
		frameBlendingType,
		guideLayer,
		nullLayer,
		cameraOrPoiAutoOrient,
		soloEnabled,
		threeDLayer,
		adjustmentLayer,
		autoOrientAlongPath,
		collapseTransformation,
		shy,
		locked,
		frameBlending,
		motionBlur,
		effectsActive,
		audioEnabled,
		enabled,
		sourceId,
		label,
		layerName,
		blendingMode,
	};
}
