const DISPLAY_NAMES: Record<string, string> = {
	"ADBE Anchor Point": "Anchor Point",
	"ADBE Position": "Position",
	"ADBE Position_0": "X Position",
	"ADBE Position_1": "Y Position",
	"ADBE Position_2": "Z Position",
	"ADBE Scale": "Scale",
	"ADBE Rotate Z": "Rotation",
	"ADBE Rotate X": "X Rotation",
	"ADBE Rotate Y": "Y Rotation",
	"ADBE Orientation": "Orientation",
	"ADBE Opacity": "Opacity",
	"ADBE Transform Group": "Transform",
	"ADBE Effect Parade": "Effects",
	"ADBE Text Properties": "Text",
	"ADBE Root Vectors Group": "Contents",
	"ADBE Layer Overrides": "Layer Overrides",
	"ADBE Camera Options Group": "Camera Options",
	"ADBE Light Options Group": "Light Options",
	"ADBE Material Options Group": "Material Options",
	"ADBE Audio Group": "Audio",
};

export function displayName(matchName: string): string {
	return DISPLAY_NAMES[matchName] ?? matchName;
}
