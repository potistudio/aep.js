import type { Layer } from "./layer.js";

export interface CompItem {
	id: number;
	name: string;
	label: number;
	width: number;
	height: number;
	frameRate: number;
	duration: number;
	bgColor: [number, number, number];
	timeScale: number;
	displayStartTime: number;
	motionBlur: boolean;
	shutterAngle: number;
	shutterPhase: number;
	motionBlurSamplesPerFrame: number;
	motionBlurAdaptiveSampleLimit: number;
	dropFrame: boolean;
	pixelAspect: number;
	layers: Layer[];
}

export type FootageSource =
	| { type: "Solid"; color: [number, number, number, number]; width: number; height: number }
	| { type: "File"; filePath: string; fileName: string; isStill: boolean }
	| { type: "Placeholder"; width: number; height: number };

export interface FootageItem {
	id: number;
	name: string;
	label: number;
	source: FootageSource;
	width: number | null;
	height: number | null;
	duration: number | null;
	frameRate: number | null;
}

export interface FolderItem {
	id: number;
	name: string;
	label: number;
	children: number[];
}

export type Item =
	| { type: "Composition"; item: CompItem }
	| { type: "Footage"; item: FootageItem }
	| { type: "Folder"; item: FolderItem };

export interface Project {
	aeVersion: string;
	fileRevision: number;
	items: Map<number, Item>;
	compositionIds: number[];
	footageIds: number[];
	xmp: string | null;
}
