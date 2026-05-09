import type { Keyframe } from "./property.js";

export interface EffectParam {
	matchName: string;
	name: string;
	value: number[];
	keyframes: Keyframe[];
}

export interface Effect {
	matchName: string;
	name: string;
	enabled: boolean;
	params: EffectParam[];
}
