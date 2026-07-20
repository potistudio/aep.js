export type { Effect, EffectParam } from "./ast/effect.js";
export type {
	BlendingMode,
	ItemType,
	KeyframeInterpolation,
	LayerType,
	TrackMatteType,
} from "./ast/enums.js";
export type { Layer, LayerFlags, Transform } from "./ast/layer.js";
export type { CompItem, FolderItem, FootageItem, FootageSource, Item, Project, RenderQueueItem, RenderQueueOutputModule, TimeSpanType } from "./ast/project.js";
export type { Keyframe, Property, PropertyGroup, PropertyNode } from "./ast/property.js";
export type { TextDocument, TextJustification } from "./ast/text.js";
export { buildProject } from "./build/index.js";
export { AepError } from "./error.js";
export type { FourCC } from "./fourcc.js";
export { generateRenderQueue } from "./generate/renderqueue.js";
export {
	generateRenderSegmentAeps,
	type GeneratedRenderSegment,
	type GenerateRenderSegmentsOptions,
	type RenderTimeSegment,
} from "./generate/segments.js";
export type { ChunkKind, RifxChunk, RifxFile } from "./rifx/chunk.js";
export { parseRifx } from "./rifx/parser.js";
export { serializeRifx } from "./rifx/writer.js";

import type { Project, RenderQueueItem } from "./ast/project.js";
import { generateRenderQueue } from "./generate/renderqueue.js";
import { buildProject } from "./build/index.js";
import { parseRifx } from "./rifx/parser.js";
import { serializeRifx } from "./rifx/writer.js";

export function parse(data: Uint8Array): Project {
	const rifx = parseRifx(data);
	return buildProject(rifx);
}

/**
 * Rewrite the render queue in an existing .aep binary and return the new binary.
 * Unknown bytes in existing chunks are preserved; only documented fields are updated.
 * Items beyond the current queue length are appended; items that go missing are dropped.
 */
export function patchRenderQueue(data: Uint8Array, items: RenderQueueItem[]): Uint8Array {
	const rifx = parseRifx(data);
	const newChunks = generateRenderQueue(rifx.chunks, items);
	return serializeRifx({ chunks: newChunks, xmp: rifx.xmp });
}
