import type { Layer } from "./layer.js";

export interface RenderQueueOutputModule {
	name: string;
	outputFileTemplate: string;
	outputFolderPath: string | null;
	formatFourCC: string;
	secondaryCodecFourCC: string | null;
	videoCodec: string | null;
	videoWidth: number | null;
	videoHeight: number | null;
	audioSampleRate: number | null;
	audioChannels: number | null;
	audioSampleBytes: number | null;
	roptCodecId: string | null;
	roptContainerFourCC: string | null;
}

export interface RenderQueueItem {
	compId: number;
	outputEnabled: boolean;
	quality: number;
	resolutionX: number;
	resolutionY: number;
	videoOutputEnabled: boolean;
	resizeEnabled: boolean;
	cropEnabled: boolean;
	cropTop: number;
	cropLeft: number;
	cropBottom: number;
	cropRight: number;
	useRegionOfInterest: boolean;
	audioOutputOn: boolean;
	audioOutputAuto: boolean;
	outputModules: RenderQueueOutputModule[];
}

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
	renderQueue: RenderQueueItem[];
}
