import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface SspcData {
	width: number;
	height: number;
	duration: number;
	frameRate: number;
	hasAlpha: boolean;
	loopCount: number;
	pixelAspect: number;
}

export function parseSspc(data: Uint8Array): SspcData {
	if (data.length < 60) {
		throw AepError.chunkParse(FOURCC.SSPC, `sspc too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: skip(32)
	// offset 32: u16 width
	const width = r.u16(32);
	// offset 34: skip(2)
	// offset 36: u16 height
	const height = r.u16(36);
	// offset 38: u32 durationDividend
	const durationDividend = r.u32(38);
	// offset 42: u32 durationDivisor
	const durationDivisor = r.u32(42);
	// offset 56: u32 frameRateBase
	const frameRateBase = r.u32(56);
	// offset 60: u16 frameRateFractional
	const frameRateFractional = data.length >= 62 ? r.u16(60) : 0;
	// offset 73: u8 alphaModeRaw
	const alphaModeRaw = data.length > 73 ? r.u8(73) : 3;
	// offset 129: u8 loop
	const loopCount = data.length > 129 ? r.u8(129) : 0;
	// offset 136: u32 pixelRatioW
	const pixelRatioW = data.length >= 140 ? r.u32(136) : 1;
	// offset 140: u32 pixelRatioH
	const pixelRatioH = data.length >= 144 ? r.u32(140) : 1;

	const duration = durationDivisor > 0 ? durationDividend / durationDivisor : 0.0;
	const frameRate = frameRateBase + (frameRateFractional > 0 ? frameRateFractional / 65536.0 : 0.0);
	const pixelAspect = pixelRatioH > 0 ? pixelRatioW / pixelRatioH : 1.0;

	return {
		width,
		height,
		duration,
		frameRate,
		hasAlpha: alphaModeRaw !== 3,
		loopCount,
		pixelAspect,
	};
}
