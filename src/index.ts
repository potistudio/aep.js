export type { Effect, EffectParam } from "./ast/effect.js";
export type {
	BlendingMode,
	ItemType,
	KeyframeInterpolation,
	LayerType,
	TrackMatteType,
} from "./ast/enums.js";
export type { Layer, LayerFlags, Transform } from "./ast/layer.js";
export type { CompItem, FolderItem, FootageItem, FootageSource, Item, Project, RenderQueueItem, RenderQueueOutputModule } from "./ast/project.js";
export type { Keyframe, Property, PropertyGroup, PropertyNode } from "./ast/property.js";
export type { TextDocument, TextJustification } from "./ast/text.js";
export { buildProject } from "./build/index.js";
export { AepError } from "./error.js";
export type { FourCC } from "./fourcc.js";
export type { ChunkKind, RifxChunk, RifxFile } from "./rifx/chunk.js";
export { parseRifx } from "./rifx/parser.js";

import type { Project } from "./ast/project.js";
import { buildProject } from "./build/index.js";
import { parseRifx } from "./rifx/parser.js";

export function parse(data: Uint8Array): Project {
	const rifx = parseRifx(data);
	return buildProject(rifx);
}
