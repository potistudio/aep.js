import type { KeyframeInterpolation } from "./enums.js";

export interface Keyframe {
	time: number;
	values: number[];
	interpolationIn: KeyframeInterpolation;
	interpolationOut: KeyframeInterpolation;
}

export interface Property {
	matchName: string;
	name: string;
	dimensions: number;
	value: number[];
	keyframes: Keyframe[];
	isStatic: boolean;
	isSpatial: boolean;
	expressionEnabled: boolean;
	expression: string | null;
}

export interface PropertyGroup {
	matchName: string;
	name: string;
	enabled: boolean;
	properties: PropertyNode[];
}

export type PropertyNode = { type: "property"; property: Property } | { type: "group"; group: PropertyGroup };
