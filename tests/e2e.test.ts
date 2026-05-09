import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { parse } from "../src/index.js";

const AEP_PATH = new URL("../refs/dot-aep/assets/INSP2501-C113-PeopleMakeTheDifference.aep", import.meta.url);

function loadProject() {
	const data = new Uint8Array(readFileSync(AEP_PATH));
	return parse(data);
}

describe("E2E: INSP2501-C113-PeopleMakeTheDifference.aep", () => {
	test("project-level metadata", () => {
		const project = loadProject();
		assert.equal(project.aeVersion, "25.1.0");
		assert.equal(project.fileRevision, 59903);
		assert.equal(project.compositionIds.length, 84);
		assert.equal(project.footageIds.length, 74);
		assert.equal(project.items.size, 232);
		assert.ok(project.xmp !== null, "expected XMP metadata");
		assert.ok(project.xmp?.includes("xmpmeta"), "XMP should contain xmpmeta element");
	});

	test("composition 944: INSP2501-C113-PeopleMakeTheDifference-BUIC_15", () => {
		const project = loadProject();
		const item = project.items.get(944);
		assert.ok(item, "item 944 not found");
		assert.equal(item.type, "Composition");
		if (item.type !== "Composition") return;

		const comp = item.item;
		assert.equal(comp.name, "INSP2501-C113-PeopleMakeTheDifference-BUIC_15");
		assert.equal(comp.width, 1920);
		assert.equal(comp.height, 1080);
		assert.ok(Math.abs(comp.frameRate - 29.97) < 0.01, `frameRate=${comp.frameRate}`);
		assert.ok(Math.abs(comp.duration - 15.0484) < 0.01, `duration=${comp.duration}`);
		assert.equal(comp.layers.length, 10);
		assert.equal(comp.label, 15);
		assert.ok(Math.abs(comp.pixelAspect - 1.0) < 0.001, `pixelAspect=${comp.pixelAspect}`);
	});

	test("composition 944: layer names and types", () => {
		const project = loadProject();
		const item = project.items.get(944);
		assert.ok(item?.type === "Composition");
		if (item.type !== "Composition") return;

		const layers = item.item.layers;
		const layerById = new Map(layers.map((l) => [l.id, l]));

		const l1681 = layerById.get(1681);
		assert.ok(l1681, "layer 1681 not found");
		assert.equal(l1681?.name, "Finance a New  2025 GMC Sierra 1500 ");

		const l1680 = layerById.get(1680);
		assert.ok(l1680, "layer 1680 not found");
		assert.equal(l1680?.name, "4% for 72 months ");
	});

	test("composition 1001: BUIC_Dealer Bars", () => {
		const project = loadProject();
		const item = project.items.get(1001);
		assert.ok(item, "item 1001 not found");
		assert.equal(item.type, "Composition");
		if (item.type !== "Composition") return;

		const comp = item.item;
		assert.equal(comp.name, "BUIC_Dealer Bars");
		assert.equal(comp.layers.length, 6);
		assert.ok(Math.abs(comp.duration - 30.03) < 0.01, `duration=${comp.duration}`);

		const layerNames = comp.layers.map((l) => l.name);
		assert.ok(layerNames.includes("URL"), "expected URL layer");
		assert.ok(layerNames.includes("ADDRESS"), "expected ADDRESS layer");
		assert.ok(layerNames.includes("PHONE"), "expected PHONE layer");
	});

	test("composition 1001: dealer bar layers have effects", () => {
		const project = loadProject();
		const item = project.items.get(1001);
		assert.ok(item?.type === "Composition");
		if (item.type !== "Composition") return;

		for (const layer of item.item.layers) {
			if (["URL", "ADDRESS", "PHONE", "Top bar", "Bottom bar"].includes(layer.name)) {
				assert.ok(layer.effects.length > 0, `layer "${layer.name}" expected effects`);
			}
		}
	});

	test("composition 1057: BUIC_Parent Text has 12 layers", () => {
		const project = loadProject();
		const item = project.items.get(1057);
		assert.ok(item, "item 1057 not found");
		assert.equal(item.type, "Composition");
		if (item.type !== "Composition") return;

		assert.equal(item.item.name, "BUIC_Parent Text");
		assert.equal(item.item.layers.length, 12);
	});

	test("all compositions are 1920x1080 at ~29.97fps", () => {
		const project = loadProject();
		for (const id of project.compositionIds) {
			const item = project.items.get(id);
			assert.ok(item?.type === "Composition");
			if (item.type !== "Composition") continue;
			const c = item.item;
			assert.equal(c.width, 1920, `comp ${id} "${c.name}" width`);
			assert.equal(c.height, 1080, `comp ${id} "${c.name}" height`);
			assert.ok(Math.abs(c.frameRate - 29.97) < 0.01, `comp ${id} "${c.name}" frameRate=${c.frameRate}`);
		}
	});

	test("footage items have name and source", () => {
		const project = loadProject();
		let checked = 0;
		for (const id of project.footageIds) {
			const item = project.items.get(id);
			assert.ok(item?.type === "Footage", `item ${id} expected Footage`);
			if (item.type !== "Footage") continue;
			assert.ok(item.item.name.length > 0, `footage ${id} expected non-empty name`);
			assert.ok(item.item.source.type.length > 0, `footage ${id} expected source type`);
			if (++checked >= 10) break;
		}
	});
});
