import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import { parse, parseRifx } from "../src/index.js";

function makeLeafChunk(fourcc: string, data: Uint8Array): Uint8Array {
	const buf = new Uint8Array(4 + 4 + data.length + (data.length % 2 !== 0 ? 1 : 0));
	const view = new DataView(buf.buffer);
	buf[0] = fourcc.charCodeAt(0);
	buf[1] = fourcc.charCodeAt(1);
	buf[2] = fourcc.charCodeAt(2);
	buf[3] = fourcc.charCodeAt(3);
	view.setUint32(4, data.length, false);
	buf.set(data, 8);
	return buf;
}

function makeList(listType: string, children: Uint8Array): Uint8Array {
	const bodyLen = 4 + children.length;
	const buf = new Uint8Array(4 + 4 + bodyLen);
	const view = new DataView(buf.buffer);
	buf[0] = 0x4c;
	buf[1] = 0x49;
	buf[2] = 0x53;
	buf[3] = 0x54; // LIST
	view.setUint32(4, bodyLen, false);
	buf[8] = listType.charCodeAt(0);
	buf[9] = listType.charCodeAt(1);
	buf[10] = listType.charCodeAt(2);
	buf[11] = listType.charCodeAt(3);
	buf.set(children, 12);
	return buf;
}

function makeRifx(inner: Uint8Array): Uint8Array {
	const total = 4 + inner.length;
	const buf = new Uint8Array(4 + 4 + 4 + inner.length);
	const view = new DataView(buf.buffer);
	// RIFX
	buf[0] = 0x52;
	buf[1] = 0x49;
	buf[2] = 0x46;
	buf[3] = 0x58;
	view.setUint32(4, total, false);
	// Egg!
	buf[8] = 0x45;
	buf[9] = 0x67;
	buf[10] = 0x67;
	buf[11] = 0x21;
	buf.set(inner, 12);
	return buf;
}

function concat(...arrays: Uint8Array[]): Uint8Array {
	const total = arrays.reduce((s, a) => s + a.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const a of arrays) {
		out.set(a, offset);
		offset += a.length;
	}
	return out;
}

function makeHead(): Uint8Array {
	const data = new Uint8Array(20);
	const view = new DataView(data.buffer);
	// ae_version_major = 3*8+0 = 24, minor=1, patch=2
	const versionBits = (3 << 26) | (1 << 15) | (2 << 11);
	view.setUint32(4, versionBits, false);
	// file_revision = 42 at offset 18
	view.setUint16(18, 42, false);
	return makeLeafChunk("head", data);
}

function makeCdta(): Uint8Array {
	const data = new Uint8Array(204);
	const view = new DataView(data.buffer);
	// offset 5: u16 timeScaleInteger = 30
	view.setUint16(5, 30, false);
	// offset 44: u32 durationDividend = 300
	view.setUint32(44, 300, false);
	// offset 48: u32 durationDivisor = 1
	view.setUint32(48, 1, false);
	// offset 52-54: bg color rgb(20, 30, 40)
	data[52] = 20;
	data[53] = 30;
	data[54] = 40;
	// offset 140: u16 width = 1920
	view.setUint16(140, 1920, false);
	// offset 142: u16 height = 1080
	view.setUint16(142, 1080, false);
	// offset 144: u32 pixelRatioW = 1
	view.setUint32(144, 1, false);
	// offset 148: u32 pixelRatioH = 1
	view.setUint32(148, 1, false);
	// offset 156: u16 frameRateInteger = 30
	view.setUint16(156, 30, false);
	// offset 168: u32 displayStartTimeDivisor = 1
	view.setUint32(168, 1, false);
	// offset 174: u16 shutterAngle = 180
	view.setUint16(174, 180, false);
	return makeLeafChunk("cdta", data);
}

function makeIdta(itemType: number, id: number, label: number): Uint8Array {
	const data = new Uint8Array(59);
	const view = new DataView(data.buffer);
	view.setUint16(0, itemType, false);
	view.setUint32(16, id, false);
	data[58] = label;
	return makeLeafChunk("idta", data);
}

function makeUtf8(text: string): Uint8Array {
	const encoded = new TextEncoder().encode(text);
	return makeLeafChunk("Utf8", encoded);
}

describe("RIFX Parser", () => {
	test("parse minimal RIFX", () => {
		const chunk = makeLeafChunk("head", new Uint8Array([0xde, 0xad, 0xbe, 0xef]));
		const data = makeRifx(chunk);
		const result = parseRifx(data);
		assert.equal(result.chunks.length, 1);
		assert.equal(result.chunks[0]?.fourcc, "head");
		assert.equal(result.xmp, null);
	});

	test("parse XMP trailing data", () => {
		const xmpText = "<x:xmpmeta>test</x:xmpmeta>";
		const xmpBytes = new TextEncoder().encode(xmpText);
		const buf = concat(makeRifx(makeHead()), xmpBytes);
		const result = parseRifx(buf);
		assert.equal(result.xmp, xmpText);
	});

	test("invalid header throws", () => {
		const data = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 4, 0x45, 0x67, 0x67, 0x21]); // RIFF not RIFX
		assert.throws(() => parseRifx(data), /invalid RIFX header/i);
	});

	test("invalid format throws", () => {
		const data = new Uint8Array([0x52, 0x49, 0x46, 0x58, 0, 0, 0, 4, 0x57, 0x41, 0x56, 0x45]); // RIFX WAVE
		assert.throws(() => parseRifx(data), /invalid format/i);
	});
});

describe("Project Parser", () => {
	test("parse synthetic composition", () => {
		const itemChildren = concat(makeIdta(4, 1, 5), makeUtf8("Test Comp"), makeCdta());
		const item = makeList("Item", itemChildren);
		const fold = makeList("Fold", item);
		const inner = concat(makeHead(), fold);
		const data = makeRifx(inner);

		const project = parse(data);

		assert.equal(project.aeVersion, "24.1.2");
		assert.equal(project.fileRevision, 42);
		assert.equal(project.compositionIds.length, 1);
		assert.equal(project.compositionIds[0], 1);
		assert.equal(project.footageIds.length, 0);

		const item2 = project.items.get(1);
		assert.ok(item2, "item 1 not found");
		assert.equal(item2.type, "Composition");
		if (item2.type === "Composition") {
			const comp = item2.item;
			assert.equal(comp.name, "Test Comp");
			assert.equal(comp.width, 1920);
			assert.equal(comp.height, 1080);
			assert.ok(Math.abs(comp.frameRate - 30.0) < 0.01);
			assert.ok(Math.abs(comp.duration - 300.0) < 0.01);
			assert.deepEqual(comp.bgColor, [20, 30, 40]);
			assert.equal(comp.label, 5);
			assert.ok(Math.abs(comp.pixelAspect - 1.0) < 0.01);
			assert.equal(comp.shutterAngle, 180);
		}
	});

	test("parse empty project", () => {
		const data = makeRifx(makeHead());
		const project = parse(data);
		assert.equal(project.aeVersion, "24.1.2");
		assert.equal(project.items.size, 0);
		assert.equal(project.compositionIds.length, 0);
		assert.equal(project.footageIds.length, 0);
	});

	test("parse with XMP trailing", () => {
		const xmp = "<x:xmpmeta>test</x:xmpmeta>";
		const buf = concat(makeRifx(makeHead()), new TextEncoder().encode(xmp));
		const project = parse(buf);
		assert.equal(project.xmp, xmp);
	});

	test("parse real .aep file", () => {
		const filePath = new URL("../refs/dot-aep/assets/INSP2501-C113-PeopleMakeTheDifference.aep", import.meta.url);
		const data = new Uint8Array(readFileSync(filePath));
		const project = parse(data);

		assert.ok(project.items.size > 0, "expected items");
		assert.ok(project.compositionIds.length > 0, "expected compositions");

		const hasLayers = project.compositionIds.some((id) => {
			const item = project.items.get(id);
			return item?.type === "Composition" && item.item.layers.length > 0;
		});
		assert.ok(hasLayers, "expected at least one comp with layers");
	});
});
