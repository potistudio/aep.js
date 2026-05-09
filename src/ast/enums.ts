export type BlendingMode =
	| "Normal"
	| "Dissolve"
	| "DancingDissolve"
	| "Darken"
	| "Add"
	| "Multiply"
	| "ColorBurn"
	| "LinearBurn"
	| "DarkerColor"
	| "Lighten"
	| "ClassicColorBurn"
	| "Screen"
	| "ColorDodge"
	| "LinearDodge"
	| "LighterColor"
	| "Overlay"
	| "SoftLight"
	| "HardLight"
	| "LinearLight"
	| "VividLight"
	| "PinLight"
	| "HardMix"
	| "ClassicColorDodge"
	| "Difference"
	| "Hue"
	| "Exclusion"
	| "Subtract"
	| "Divide"
	| "Saturation"
	| "Color"
	| "Luminosity"
	| "AlphaAdd"
	| "StencilAlpha"
	| "StencilLuma"
	| "SilhouetteAlpha"
	| "SilhouetteLuma"
	| "LuminescentPremul";

const BLENDING_MODE_MAP: Record<number, BlendingMode> = {
	0: "Normal",
	1: "Dissolve",
	2: "DancingDissolve",
	3: "Darken",
	4: "Add",
	5: "Multiply",
	6: "ColorBurn",
	7: "LinearBurn",
	8: "DarkerColor",
	9: "Lighten",
	10: "ClassicColorBurn",
	11: "Screen",
	12: "ColorDodge",
	13: "LinearDodge",
	14: "LighterColor",
	15: "Overlay",
	16: "SoftLight",
	17: "HardLight",
	18: "LinearLight",
	19: "VividLight",
	20: "PinLight",
	21: "HardMix",
	22: "ClassicColorDodge",
	23: "Difference",
	24: "Hue",
	25: "Exclusion",
	26: "Subtract",
	27: "Divide",
	28: "Saturation",
	29: "Color",
	30: "Luminosity",
	32: "AlphaAdd",
	33: "StencilAlpha",
	34: "StencilLuma",
	35: "SilhouetteAlpha",
	36: "SilhouetteLuma",
	37: "LuminescentPremul",
};

export function blendingModeFromRaw(v: number): BlendingMode {
	return BLENDING_MODE_MAP[v] ?? "Normal";
}

export type ItemType = "Folder" | "Composition" | "Footage";

export function itemTypeFromRaw(v: number): ItemType | null {
	switch (v) {
		case 1:
			return "Folder";
		case 4:
			return "Composition";
		case 7:
			return "Footage";
		default:
			return null;
	}
}

export type LayerType = "AV" | "Text" | "Shape" | "Light" | "Camera" | "Null";

export type TrackMatteType = "Alpha" | "AlphaInverted" | "Luma" | "LumaInverted";

export type KeyframeInterpolation = "Linear" | "Bezier" | "Hold";
