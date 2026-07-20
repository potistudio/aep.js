import type { RenderQueueItem } from "../ast/project.js";
import { buildProject } from "../build/index.js";
import { parseRifx } from "../rifx/parser.js";
import { serializeRifx } from "../rifx/writer.js";
import { generateRenderQueue } from "./renderqueue.js";

/** One time window to render (seconds). */
export interface RenderTimeSegment {
	start: number;
	duration: number;
	/** Output module file template (e.g. `seg_001.mp4`). */
	outputFileTemplate: string;
}

export interface GenerateRenderSegmentsOptions {
	/** RQ item index used as template (default: first matching `compId`, else 0). */
	templateItemIndex?: number;
	/** Prefer an RQ item linked to this composition. */
	compId?: number;
}

export interface GeneratedRenderSegment {
	index: number;
	start: number;
	duration: number;
	outputFileTemplate: string;
	/** Patched .aep bytes ready to write. */
	data: Uint8Array;
}

function parseProject(data: Uint8Array) {
	return buildProject(parseRifx(data));
}

function patchQueue(data: Uint8Array, items: RenderQueueItem[]): Uint8Array {
	const rifx = parseRifx(data);
	const newChunks = generateRenderQueue(rifx.chunks, items);
	return serializeRifx({ chunks: newChunks, xmp: rifx.xmp });
}

function pickTemplateItem(items: RenderQueueItem[], options?: GenerateRenderSegmentsOptions): RenderQueueItem {
	if (items.length === 0) {
		throw new Error("Render Queue is empty; add at least one item before generating segments");
	}
	if (options?.templateItemIndex !== undefined) {
		const item = items[options.templateItemIndex];
		if (!item) throw new Error(`Render Queue item index ${options.templateItemIndex} out of range`);
		return item;
	}
	if (options?.compId !== undefined) {
		const match = items.find((it) => it.compId === options.compId);
		if (match) return match;
	}
	return items[0]!;
}

function withCustomSpan(
	template: RenderQueueItem,
	segment: RenderTimeSegment,
	compId?: number,
): RenderQueueItem {
	const modules = template.outputModules.map((mod, i) =>
		i === 0
			? { ...mod, outputFileTemplate: segment.outputFileTemplate || mod.outputFileTemplate }
			: { ...mod },
	);
	return {
		...template,
		compId: compId ?? template.compId,
		timeSpanType: "custom",
		timeSpanStart: segment.start,
		timeSpanDuration: segment.duration,
		outputModules: modules,
	};
}

/**
 * Clone `source` .aep bytes once per segment, patching the Render Queue to a
 * single Custom time-span item suitable for aerender.
 */
export function generateRenderSegmentAeps(
	source: Uint8Array,
	segments: RenderTimeSegment[],
	options?: GenerateRenderSegmentsOptions,
): GeneratedRenderSegment[] {
	if (segments.length === 0) return [];

	const project = parseProject(source);
	const template = pickTemplateItem(project.renderQueue, options);
	const compId = options?.compId ?? template.compId;

	return segments.map((segment, index) => {
		if (!(segment.duration > 0)) {
			throw new Error(`Segment ${index}: duration must be > 0 (got ${segment.duration})`);
		}
		const item = withCustomSpan(template, segment, compId);
		const data = patchQueue(source, [item]);
		return {
			index,
			start: segment.start,
			duration: segment.duration,
			outputFileTemplate: segment.outputFileTemplate,
			data,
		};
	});
}
