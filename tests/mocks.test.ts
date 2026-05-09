import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { parse } from "../src/index.js";

function load(filename: string) {
	const url = new URL(`../tests/mocks/${filename}`, import.meta.url);
	return parse(new Uint8Array(readFileSync(url)));
}

// ─── Project-level golden table ───────────────────────────────────────────────

type ProjectMeta = {
	aeVersion: string;
	fileRevision: number;
	numComps: number;
	numFootage: number;
	numItems: number;
};

const META: Record<string, ProjectMeta> = {
	"001.aep": { aeVersion: "25.6.0", fileRevision: 3382, numComps: 1, numFootage: 1, numItems: 3 },
	"002.aep": { aeVersion: "26.0.0", fileRevision: 20605, numComps: 3, numFootage: 6, numItems: 11 },
	"003.aep": { aeVersion: "25.4.0", fileRevision: 63121, numComps: 3, numFootage: 12, numItems: 20 },
	"004.aep": { aeVersion: "25.6.0", fileRevision: 39, numComps: 1, numFootage: 1, numItems: 2 },
	"005.aep": { aeVersion: "25.0.0", fileRevision: 7759, numComps: 2, numFootage: 0, numItems: 2 },
	"006.aep": { aeVersion: "25.0.0", fileRevision: 6000, numComps: 3, numFootage: 2, numItems: 6 },
	"007.aep": { aeVersion: "25.1.0", fileRevision: 12362, numComps: 4, numFootage: 2, numItems: 7 },
	"008.aep": { aeVersion: "24.6.1", fileRevision: 17843, numComps: 11, numFootage: 6, numItems: 25 },
	"009.aep": { aeVersion: "25.3.1", fileRevision: 63688, numComps: 12, numFootage: 35, numItems: 50 },
	"010.aep": { aeVersion: "26.0.0", fileRevision: 60678, numComps: 3, numFootage: 12, numItems: 16 },
	"011.aep": { aeVersion: "25.4.0", fileRevision: 6129, numComps: 15, numFootage: 34, numItems: 57 },
	"012.aep": { aeVersion: "26.0.0", fileRevision: 46114, numComps: 5, numFootage: 55, numItems: 67 },
	"013.aep": { aeVersion: "26.0.0", fileRevision: 19656, numComps: 2, numFootage: 18, numItems: 25 },
	"014.aep": { aeVersion: "25.6.4", fileRevision: 2666, numComps: 1, numFootage: 2, numItems: 3 },
	"015.aep": { aeVersion: "25.5.0", fileRevision: 1725, numComps: 6, numFootage: 6, numItems: 12 },
	"016.aep": { aeVersion: "25.4.0", fileRevision: 6129, numComps: 15, numFootage: 34, numItems: 57 },
	"017.aep": { aeVersion: "25.3.0", fileRevision: 35641, numComps: 2, numFootage: 13, numItems: 18 },
	"018.aep": { aeVersion: "25.3.0", fileRevision: 47521, numComps: 6, numFootage: 3, numItems: 10 },
};

describe("mocks: project-level metadata", () => {
	for (const [file, expected] of Object.entries(META)) {
		test(file, () => {
			const project = load(file);
			assert.equal(project.aeVersion, expected.aeVersion, "aeVersion");
			assert.equal(project.fileRevision, expected.fileRevision, "fileRevision");
			assert.equal(project.compositionIds.length, expected.numComps, "numComps");
			assert.equal(project.footageIds.length, expected.numFootage, "numFootage");
			assert.equal(project.items.size, expected.numItems, "numItems");
			assert.ok(project.xmp !== null, "hasXmp");
		});
	}
});

// ─── Per-file deep assertions ─────────────────────────────────────────────────

describe("001.aep: Glitch Effect", () => {
	test("composition metadata", () => {
		const project = load("001.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Glitch Effect");
		assert.equal(c.width, 1920);
		assert.equal(c.height, 1080);
		assert.ok(Math.abs(c.frameRate - 30) < 0.01);
		assert.ok(Math.abs(c.duration - 5.0) < 0.01);
		assert.equal(c.layers.length, 2);
		assert.deepEqual(c.bgColor, [0, 0, 0]);
	});

	test("text layer has effect", () => {
		const project = load("001.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const layers = item.item.layers;
		const textLayer = layers.find((l) => l.name === "Displace Text");
		assert.ok(textLayer, "Displace Text layer not found");
		assert.equal(textLayer?.layerType, "Text");
		assert.ok((textLayer?.effects.length ?? 0) > 0);
	});
});

describe("002.aep: multi-comp music video", () => {
	test("Master comp 1080x1920 (portrait)", () => {
		const project = load("002.aep");
		const item = project.items.get(15);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Master");
		assert.equal(c.width, 1080);
		assert.equal(c.height, 1920);
		assert.ok(Math.abs(c.frameRate - 30) < 0.01);
		assert.ok(Math.abs(c.duration - 23.5) < 0.01);
		assert.equal(c.layers.length, 10);
	});

	test("Pre-comp 1 has shape layers", () => {
		const project = load("002.aep");
		const item = project.items.get(54);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Pre-comp 1");
		assert.equal(c.layers.length, 4);
		assert.ok(c.layers.every((l) => l.layerType === "Shape"));
	});
});

describe("003.aep: Master_2 with Japanese text layers", () => {
	test("Master_2 comp 1440x1080 @24fps, 34 layers", () => {
		const project = load("003.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Master_2");
		assert.equal(c.width, 1440);
		assert.equal(c.height, 1080);
		assert.ok(Math.abs(c.frameRate - 24) < 0.01);
		assert.equal(c.layers.length, 34);
	});

	test("contains Noise layer with Divide blend mode", () => {
		const project = load("003.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const noise = item.item.layers.find((l) => l.name === "Noise");
		assert.ok(noise, "Noise layer not found");
		assert.equal(noise?.blendingMode, "Divide");
	});
});

describe("005.aep: no footage", () => {
	test("zero footage items", () => {
		const project = load("005.aep");
		assert.equal(project.footageIds.length, 0);
	});

	test("shape layer comp has 5 effects", () => {
		const project = load("005.aep");
		const item = project.items.get(14);
		assert.ok(item?.type === "Composition");
		const layer = item.item.layers[0];
		assert.ok(layer, "expected at least 1 layer");
		assert.equal(layer.layerType, "Shape");
		assert.equal(layer.effects.length, 5);
	});
});

describe("007.aep: 4K compositions", () => {
	test("Captain Qubz comp is 3840x2160", () => {
		const project = load("007.aep");
		const item = project.items.get(70);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Captain Qubz - Never Stop");
		assert.equal(c.width, 3840);
		assert.equal(c.height, 2160);
		assert.ok(Math.abs(c.frameRate - 25) < 0.01);
		assert.ok(Math.abs(c.duration - 159.48) < 0.01);
	});

	test("short comp (0.8s) with shape and AV layers", () => {
		const project = load("007.aep");
		const item = project.items.get(97);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.ok(Math.abs(c.duration - 0.8) < 0.01);
		assert.equal(c.layers.length, 2);
	});
});

describe("008.aep: GodEye2 with mixed blend modes", () => {
	test("GodEye2 comp @29.97fps, 19 layers", () => {
		const project = load("008.aep");
		const item = project.items.get(201);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "GodEye2");
		assert.equal(c.width, 3840);
		assert.equal(c.height, 2160);
		assert.ok(Math.abs(c.frameRate - 29.97) < 0.01);
		assert.ok(Math.abs(c.duration - 3.003) < 0.01);
		assert.equal(c.layers.length, 19);
	});

	test("GodEye2 has LinearBurn and Screen blend modes", () => {
		const project = load("008.aep");
		const item = project.items.get(201);
		assert.ok(item?.type === "Composition");
		const blends = new Set(item.item.layers.map((l) => l.blendingMode));
		assert.ok(blends.has("LinearBurn"), "expected LinearBurn blend");
		assert.ok(blends.has("Screen"), "expected Screen blend");
	});

	test("bg color is non-black [31,31,31]", () => {
		const project = load("008.aep");
		const item = project.items.get(201);
		assert.ok(item?.type === "Composition");
		assert.deepEqual(item.item.bgColor, [31, 31, 31]);
	});
});

describe("009.aep: large project with camera layer", () => {
	test("main comp has 70 layers", () => {
		const project = load("009.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		assert.equal(item.item.layers.length, 70);
	});

	test("プリコンポジション 2 has camera layer", () => {
		const project = load("009.aep");
		const item = project.items.get(862);
		assert.ok(item?.type === "Composition");
		const camera = item.item.layers.find((l) => l.layerType === "Camera");
		assert.ok(camera, "expected camera layer");
		assert.equal(camera?.name, "カメラ 1");
	});
});

describe("011.aep: Devil's Devil music video", () => {
	test("_Master_ has 23 layers over 106s", () => {
		const project = load("011.aep");
		const item = project.items.get(2);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "_Master_");
		assert.equal(c.layers.length, 23);
		assert.ok(Math.abs(c.duration - 106.0) < 0.01);
	});

	test("UniversalAudio is 50x50", () => {
		const project = load("011.aep");
		const item = project.items.get(2390);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "UniversalAudio");
		assert.equal(c.width, 50);
		assert.equal(c.height, 50);
	});

	test("audio footage has non-empty name", () => {
		const project = load("011.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Footage");
		assert.ok(item.item.name.includes("Devil"));
	});
});

describe("012.aep: 55 footage items", () => {
	test("55 footage, 5 compositions", () => {
		const project = load("012.aep");
		assert.equal(project.footageIds.length, 55);
		assert.equal(project.compositionIds.length, 5);
	});

	test("Master comp 1440x1080 @30fps, 8 layers", () => {
		const project = load("012.aep");
		const item = project.items.get(2);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Master");
		assert.equal(c.width, 1440);
		assert.equal(c.height, 1080);
		assert.ok(Math.abs(c.frameRate - 30) < 0.01);
		assert.equal(c.layers.length, 8);
	});
});

describe("013.aep: iPhone portrait (1170x2532)", () => {
	test("DEADLINE comp is 1170x2532", () => {
		const project = load("013.aep");
		const item = project.items.get(18);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "DEADLINE");
		assert.equal(c.width, 1170);
		assert.equal(c.height, 2532);
		assert.ok(Math.abs(c.duration - 1.0) < 0.01);
	});

	test("Master has Luminosity and ColorBurn blend layers", () => {
		const project = load("013.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const blends = new Set(item.item.layers.map((l) => l.blendingMode));
		assert.ok(blends.has("Luminosity"), "expected Luminosity blend");
		assert.ok(blends.has("ColorBurn"), "expected ColorBurn blend");
	});
});

describe("016.aep: identical to 011.aep", () => {
	test("same revision and composition count as 011.aep", () => {
		const p011 = load("011.aep");
		const p016 = load("016.aep");
		assert.equal(p016.fileRevision, p011.fileRevision);
		assert.equal(p016.compositionIds.length, p011.compositionIds.length);
		assert.equal(p016.footageIds.length, p011.footageIds.length);
	});
});

describe("017.aep: _Master_ short film", () => {
	test("_Master_ 7.7333s, 23 layers", () => {
		const project = load("017.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "_Master_");
		assert.ok(Math.abs(c.duration - 7.7333) < 0.001);
		assert.equal(c.layers.length, 23);
	});

	test("Cinemascope layer present", () => {
		const project = load("017.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const cine = item.item.layers.find((l) => l.name === "Cinemascope");
		assert.ok(cine, "Cinemascope layer not found");
	});
});

describe("018.aep: @29.97fps outline animations", () => {
	test("Multicut初心者講座 comp @29.97fps, 13 layers", () => {
		const project = load("018.aep");
		const item = project.items.get(1);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "Multicut初心者講座");
		assert.ok(Math.abs(c.frameRate - 29.97) < 0.01);
		assert.ok(Math.abs(c.duration - 15.015) < 0.01);
		assert.equal(c.layers.length, 13);
	});

	test("みんな comp has 15 Shape layers", () => {
		const project = load("018.aep");
		const item = project.items.get(626);
		assert.ok(item?.type === "Composition");
		const c = item.item;
		assert.equal(c.name, "みんな");
		assert.equal(c.layers.length, 15);
		const shapeCount = c.layers.filter((l) => l.layerType === "Shape").length;
		assert.equal(shapeCount, 14);
	});
});
