export type TextJustification = "Left" | "Center" | "Right" | "Full";

export interface TextDocument {
	text: string;
	fontSize: number;
	fontFamily: string;
	fontStyle: string;
	color: [number, number, number];
	justification: TextJustification;
	tracking: number | null;
	leading: number | null;
	baselineShift: number | null;
	strokeColor: [number, number, number] | null;
	strokeWidth: number | null;
	strokeEnabled: boolean | null;
	fillEnabled: boolean | null;
}
