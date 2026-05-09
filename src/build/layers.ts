import type { LayerType } from "../ast/enums.js";
import { blendingModeFromRaw } from "../ast/enums.js";
import type { Layer, LayerFlags, Transform } from "../ast/layer.js";
import { defaultTransform } from "../ast/layer.js";
import type { PropertyGroup } from "../ast/property.js";
import type { TextDocument } from "../ast/text.js";
import type { LdtaData } from "../chunks/ldta.js";
import { parseLdta } from "../chunks/ldta.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import {
	chunkChildren,
	chunkData,
	filterByListType,
	findByListType,
	findByType,
	listType,
	strContents,
} from "../rifx/chunk.js";
import { parseEffectsParade } from "./effects.js";
import { groupByMatchName, parseProperty, parsePropertyGroup } from "./properties.js";

export function parseLayers(chunks: RifxChunk[], timeScale: number): Layer[] {
	return filterByListType(chunks, FOURCC.LAYR)
		.map((layerList) => parseLayer(chunkChildren(layerList), timeScale))
		.filter((l): l is Layer => l !== null);
}

function parseLayer(chunks: RifxChunk[], timeScale: number): Layer | null {
	const ldtaChunk = findByType(chunks, FOURCC.LDTA);
	if (!ldtaChunk) return null;

	let ldta: LdtaData;
	try {
		ldta = parseLdta(chunkData(ldtaChunk));
	} catch {
		return null;
	}

	const utf8Chunk = findByType(chunks, FOURCC.UTF8);
	const name = utf8Chunk ? strContents(utf8Chunk) || ldta.layerName : ldta.layerName;

	const stretch = ldta.stretchDividend !== 0 ? (ldta.stretchDividend / 16384.0) * 100.0 : 100.0;

	let layerType: LayerType = ldta.nullLayer ? "Null" : "AV";
	let transform = defaultTransform();
	let effects: Layer["effects"] = [];
	let textDocument: TextDocument | null = null;
	const propertyGroups: PropertyGroup[] = [];
	let parentLayerId: number | null = null;

	const tdgpList = findByListType(chunks, FOURCC.TDGP);
	if (tdgpList) {
		const groups = groupByMatchName(chunkChildren(tdgpList));

		for (const group of groups) {
			switch (group.matchName) {
				case "ADBE Root Vectors Group":
					layerType = "Shape";
					break;
				case "ADBE Text Properties":
					layerType = "Text";
					textDocument = parseTextFromGroup(group.chunks);
					break;
				case "ADBE Camera Options Group":
					layerType = "Camera";
					break;
				case "ADBE Light Options Group":
					layerType = "Light";
					break;
				case "ADBE Transform Group":
					transform = parseTransformGroup(group.chunks, timeScale);
					break;
				case "ADBE Effect Parade":
					effects = parseEffectsParade(group.chunks, timeScale);
					break;
				default:
					break;
			}

			const pg = parsePropertyGroup(group.matchName, group.chunks, timeScale);
			if (pg) propertyGroups.push(pg);
		}
	}

	// Parse parent layer from tdbs LIST.
	const tdbsList = findByListType(chunks, FOURCC.TDBS);
	if (tdbsList) {
		for (const pg of groupByMatchName(chunkChildren(tdbsList))) {
			if (pg.matchName === "ADBE Layer Parent") {
				const prop = parseProperty(pg.matchName, pg.chunks, timeScale);
				if (prop && prop.value.length > 0 && prop.value[0] !== 0) {
					parentLayerId = prop.value[0] ?? 0;
				}
			}
		}
	}

	const flags: LayerFlags = {
		enabled: ldta.enabled,
		locked: ldta.locked,
		shy: ldta.shy,
		solo: ldta.soloEnabled,
		threeD: ldta.threeDLayer,
		adjustment: ldta.adjustmentLayer,
		nullLayer: ldta.nullLayer,
		guide: ldta.guideLayer,
		collapseTransformation: ldta.collapseTransformation,
		motionBlur: ldta.motionBlur,
		effectsActive: ldta.effectsActive,
		audioEnabled: ldta.audioEnabled,
	};

	return {
		id: ldta.layerId,
		name,
		layerType,
		label: ldta.label,
		sourceId: ldta.sourceId,
		parentLayerId,
		flags,
		blendingMode: blendingModeFromRaw(ldta.blendingMode),
		inPoint: ldta.inPoint,
		outPoint: ldta.outPoint,
		startTime: ldta.startTime,
		stretch,
		transform,
		effects,
		textDocument,
		trackMatteType: null,
		propertyGroups,
	};
}

function parseTransformGroup(chunks: RifxChunk[], timeScale: number): Transform {
	const transform = defaultTransform();

	// Look for nested tdgp LIST.
	const tdgpList = chunks.find(
		(c) => (c.fourcc === FOURCC.LIST || c.fourcc === FOURCC.FOLD) && listType(c) === FOURCC.TDGP,
	);
	const innerChunks = tdgpList ? chunkChildren(tdgpList) : chunks;
	const groups = groupByMatchName(innerChunks);

	for (const { matchName, chunks: groupChunks } of groups) {
		const prop = parseProperty(matchName, groupChunks, timeScale);
		if (!prop) continue;
		switch (matchName) {
			case "ADBE Anchor Point":
				transform.anchorPoint = prop;
				break;
			case "ADBE Position":
				transform.position = prop;
				break;
			case "ADBE Scale":
				transform.scale = prop;
				break;
			case "ADBE Rotate Z":
				transform.rotation = prop;
				break;
			case "ADBE Opacity":
				transform.opacity = prop;
				break;
			case "ADBE Rotate X":
				transform.xRotation = prop;
				break;
			case "ADBE Rotate Y":
				transform.yRotation = prop;
				break;
			case "ADBE Orientation":
				transform.orientation = prop;
				break;
			default:
				break;
		}
	}

	return transform;
}

function parseTextFromGroup(chunks: RifxChunk[]): TextDocument | null {
	for (const chunk of chunks) {
		if (chunk.fourcc === FOURCC.UTF8) {
			const text = strContents(chunk);
			if (text.length > 0) {
				return {
					text,
					fontSize: 36.0,
					fontFamily: "Arial",
					fontStyle: "Regular",
					color: [1.0, 1.0, 1.0],
					justification: "Left",
					tracking: null,
					leading: null,
					baselineShift: null,
					strokeColor: null,
					strokeWidth: null,
					strokeEnabled: null,
					fillEnabled: null,
				};
			}
		}
		if (chunk.fourcc === FOURCC.LIST || chunk.fourcc === FOURCC.FOLD) {
			const doc = parseTextFromGroup(chunkChildren(chunk));
			if (doc) return doc;
		}
	}
	return null;
}
