import type { CompItem } from "../ast/project.js";
import type { CdtaData } from "../chunks/cdta.js";
import { parseCdta } from "../chunks/cdta.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkData, findByType } from "../rifx/chunk.js";
import { parseLayers } from "./layers.js";

export function parseComposition(chunks: RifxChunk[], id: number, name: string, label: number): CompItem | null {
	const cdtaChunk = findByType(chunks, FOURCC.CDTA);
	if (!cdtaChunk) return null;

	let cdta: CdtaData;
	try {
		cdta = parseCdta(chunkData(cdtaChunk));
	} catch {
		return null;
	}

	const cdrpChunk = findByType(chunks, FOURCC.CDRP);
	const dropFrame = cdrpChunk ? chunkData(cdrpChunk).length > 0 && (chunkData(cdrpChunk)[0] ?? 0) !== 0 : false;

	const layers = parseLayers(chunks, cdta.timeScale);

	return {
		id,
		name,
		label,
		width: cdta.width,
		height: cdta.height,
		frameRate: cdta.frameRate,
		duration: cdta.duration,
		bgColor: cdta.bgColor,
		timeScale: cdta.timeScale,
		displayStartTime: cdta.displayStartTime,
		motionBlur: cdta.motionBlur,
		shutterAngle: cdta.shutterAngle,
		shutterPhase: cdta.shutterPhase,
		motionBlurSamplesPerFrame: cdta.motionBlurSamplesPerFrame,
		motionBlurAdaptiveSampleLimit: cdta.motionBlurAdaptiveSampleLimit,
		dropFrame,
		pixelAspect: cdta.pixelAspect,
		layers,
	};
}
