import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface CdtaData {
	timeScale: number;
	duration: number;
	width: number;
	height: number;
	frameRate: number;
	bgColor: [number, number, number];
	motionBlur: boolean;
	shutterAngle: number;
	shutterPhase: number;
	motionBlurSamplesPerFrame: number;
	motionBlurAdaptiveSampleLimit: number;
	frameBlending: boolean;
	displayStartTime: number;
	pixelAspect: number;
}

export function parseCdta(data: Uint8Array): CdtaData {
	if (data.length < 180) {
		throw AepError.chunkParse(FOURCC.CDTA, `cdta too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 5: u16 timeScaleInteger
	const timeScaleInteger = r.u16(5);
	// offset 7: u8 timeScaleFractional
	const timeScaleFractional = r.u8(7);
	const timeScale = timeScaleInteger + timeScaleFractional / 256.0;

	// offset 44: u32 durationDividend
	const durationDividend = r.u32(44);
	// offset 48: u32 durationDivisor
	const durationDivisor = r.u32(48);

	// offset 52: bgR, bgG, bgB
	const bgR = r.u8(52);
	const bgG = r.u8(53);
	const bgB = r.u8(54);

	// offset 139: flagByte2
	const flagByte2 = r.u8(139);
	const frameBlending = (flagByte2 & 0x10) !== 0;
	const motionBlur = (flagByte2 & 0x08) !== 0;

	// offset 140: u16 width
	const width = r.u16(140);
	// offset 142: u16 height
	const height = r.u16(142);

	// offset 144: u32 pixelRatioW
	const pixelRatioW = r.u32(144);
	// offset 148: u32 pixelRatioH
	const pixelRatioH = r.u32(148);

	// offset 156: u16 frameRateInteger
	const frameRateInteger = r.u16(156);
	// offset 158: u16 frameRateFractional
	const frameRateFractional = r.u16(158);

	// offset 164: s32 displayStartTimeDividend
	const displayStartTimeDividend = r.i32(164);
	// offset 168: u32 displayStartTimeDivisor
	const displayStartTimeDivisor = r.u32(168);

	// offset 174: u16 shutterAngle
	const shutterAngle = r.u16(174);

	// offset 180: s32 shutterPhase
	const shutterPhase = data.length >= 184 ? r.i32(180) : 0;

	// offset 196: s32 motionBlurAdaptiveSampleLimit
	const motionBlurAdaptiveSampleLimit = data.length >= 200 ? r.i32(196) : 0;
	// offset 200: s32 motionBlurSamplesPerFrame
	const motionBlurSamplesPerFrame = data.length >= 204 ? r.i32(200) : 0;

	const duration = durationDivisor > 0 ? durationDividend / durationDivisor : 0.0;
	const frameRate = frameRateInteger + (frameRateFractional > 0 ? frameRateFractional / 65536.0 : 0.0);
	const displayStartTime = displayStartTimeDivisor > 0 ? displayStartTimeDividend / displayStartTimeDivisor : 0.0;
	const pixelAspect = pixelRatioH > 0 ? pixelRatioW / pixelRatioH : 1.0;

	return {
		timeScale,
		duration,
		width,
		height,
		frameRate,
		bgColor: [bgR, bgG, bgB],
		motionBlur,
		shutterAngle,
		shutterPhase,
		motionBlurSamplesPerFrame,
		motionBlurAdaptiveSampleLimit,
		frameBlending,
		displayStartTime,
		pixelAspect,
	};
}
