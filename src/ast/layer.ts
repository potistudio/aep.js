import type { Effect } from "./effect.js";
import type { BlendingMode, LayerType, TrackMatteType } from "./enums.js";
import type { Property, PropertyGroup } from "./property.js";
import type { TextDocument } from "./text.js";

export interface LayerFlags {
	enabled: boolean;
	locked: boolean;
	shy: boolean;
	solo: boolean;
	threeD: boolean;
	adjustment: boolean;
	nullLayer: boolean;
	guide: boolean;
	collapseTransformation: boolean;
	motionBlur: boolean;
	effectsActive: boolean;
	audioEnabled: boolean;
}

export interface Transform {
	anchorPoint: Property;
	position: Property;
	scale: Property;
	rotation: Property;
	opacity: Property;
	xRotation: Property | null;
	yRotation: Property | null;
	orientation: Property | null;
}

export interface Layer {
	id: number;
	name: string;
	layerType: LayerType;
	label: number;
	sourceId: number;
	parentLayerId: number | null;
	flags: LayerFlags;
	blendingMode: BlendingMode;
	inPoint: number;
	outPoint: number;
	startTime: number;
	stretch: number;
	transform: Transform;
	effects: Effect[];
	textDocument: TextDocument | null;
	trackMatteType: TrackMatteType | null;
	propertyGroups: PropertyGroup[];
}

function defaultProp(matchName: string, name: string, value: number[]): Property {
	return {
		matchName,
		name,
		dimensions: value.length,
		value,
		keyframes: [],
		isStatic: true,
		isSpatial: false,
		expressionEnabled: false,
		expression: null,
	};
}

export function defaultTransform(): Transform {
	return {
		anchorPoint: defaultProp("ADBE Anchor Point", "Anchor Point", [0.0, 0.0, 0.0]),
		position: defaultProp("ADBE Position", "Position", [0.0, 0.0, 0.0]),
		scale: defaultProp("ADBE Scale", "Scale", [100.0, 100.0, 100.0]),
		rotation: defaultProp("ADBE Rotate Z", "Rotation", [0.0]),
		opacity: defaultProp("ADBE Opacity", "Opacity", [100.0]),
		xRotation: null,
		yRotation: null,
		orientation: null,
	};
}
