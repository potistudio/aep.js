import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

import { parse, patchRenderQueue } from "../src/index.js";
import { parseRifx } from "../src/rifx/parser.js";
import { chunkChildren, chunkData, findByType, listType } from "../src/rifx/chunk.js";

const here = dirname(fileURLToPath(import.meta.url));
const queueDir = join(here, "../../../After Effects Script/Differender/research");

function queuePath(n: number): string {
	return join(queueDir, `Queue-${n}.aep`);
}

function outerLdat(buf: Uint8Array): Uint8Array {
	const lrdr = parseRifx(buf).chunks.find((c) => listType(c) === "LRdr");
	assert.ok(lrdr);
	const outer = chunkChildren(lrdr!).find((c) => listType(c) === "list");
	assert.ok(outer);
	return chunkData(findByType(chunkChildren(outer!), "ldat")!);
}

const hasSamples = existsSync(queuePath(0));

describe("render queue parse (Queue-*.aep)", { skip: !hasSamples }, () => {
	test("Queue-0 has empty render queue", () => {
		const project = parse(new Uint8Array(readFileSync(queuePath(0))));
		assert.equal(project.renderQueue.length, 0);
	});

	test("Queue-1 parses one item with H264 OM", () => {
		const project = parse(new Uint8Array(readFileSync(queuePath(1))));
		assert.equal(project.renderQueue.length, 1);
		const item = project.renderQueue[0]!;
		assert.equal(item.compId, 1);
		assert.equal(item.renderSettingsName, "Best Settings");
		assert.equal(item.quality, 2);
		assert.equal(item.resolutionX, 1);
		assert.equal(item.resolutionY, 1);
		assert.equal(item.videoOutputEnabled, true);
		assert.equal(item.outputModules.length, 1);
		assert.match(item.outputModules[0]!.name, /H\.264/);
		assert.equal(item.outputModules[0]!.videoCodec, "H264");
		assert.equal(item.outputModules[0]!.videoWidth, 1920);
		assert.equal(item.outputModules[0]!.videoHeight, 1080);
	});

	test("Queue-2 and Queue-3 parse N distinct items (not collapsed OM list)", () => {
		for (const n of [2, 3] as const) {
			const project = parse(new Uint8Array(readFileSync(queuePath(n))));
			assert.equal(project.renderQueue.length, n, `Queue-${n} item count`);
			for (const item of project.renderQueue) {
				assert.equal(item.compId, 1);
				assert.equal(item.renderSettingsName, "Best Settings");
				assert.equal(item.outputModules.length, 1);
			}
		}
	});

	test("patchRenderQueue round-trips Queue-3 item count and fields", () => {
		const raw = new Uint8Array(readFileSync(queuePath(3)));
		const project = parse(raw);
		assert.equal(project.renderQueue.length, 3);

		const patched = patchRenderQueue(raw, project.renderQueue);
		const again = parse(patched);
		assert.equal(again.renderQueue.length, 3);
		for (let i = 0; i < 3; i++) {
			assert.equal(again.renderQueue[i]!.compId, project.renderQueue[i]!.compId);
			assert.equal(again.renderQueue[i]!.quality, project.renderQueue[i]!.quality);
			assert.equal(again.renderQueue[i]!.renderSettingsName, project.renderQueue[i]!.renderSettingsName);
			assert.equal(again.renderQueue[i]!.outputModules[0]!.name, project.renderQueue[i]!.outputModules[0]!.name);
		}
	});

	test("patchRenderQueue can shrink Queue-3 to 1 item", () => {
		const raw = new Uint8Array(readFileSync(queuePath(3)));
		const project = parse(raw);
		const one = [project.renderQueue[0]!];
		const patched = patchRenderQueue(raw, one);
		const again = parse(patched);
		assert.equal(again.renderQueue.length, 1);
		assert.equal(again.renderQueue[0]!.compId, 1);
		assert.equal(again.renderQueue[0]!.outputModules.length, 1);
	});

	test("patchRenderQueue can grow Queue-1 to 2 items", () => {
		const raw = new Uint8Array(readFileSync(queuePath(1)));
		const project = parse(raw);
		const two = [project.renderQueue[0]!, { ...project.renderQueue[0]!, quality: 1 }];
		const patched = patchRenderQueue(raw, two);
		const again = parse(patched);
		assert.equal(again.renderQueue.length, 2);
		assert.equal(again.renderQueue[0]!.quality, 2);
		assert.equal(again.renderQueue[1]!.quality, 1);
	});

	test("Queue-1 parses Work Area Only time span", () => {
		const project = parse(new Uint8Array(readFileSync(queuePath(1))));
		const item = project.renderQueue[0]!;
		assert.equal(item.timeSpanType, "workArea");
		assert.equal(item.timeSpanStart, null);
		assert.equal(item.timeSpanDuration, null);
	});

	test("Queue-Custom.aep parses Custom start=1s duration=3s", () => {
		const customPath = join(queueDir, "Queue-Custom.aep");
		assert.ok(existsSync(customPath), "Queue-Custom.aep missing");
		const project = parse(new Uint8Array(readFileSync(customPath)));
		const item = project.renderQueue[0]!;
		assert.equal(item.timeSpanType, "custom");
		assert.ok(item.timeSpanStart !== null);
		assert.ok(Math.abs(item.timeSpanStart! - 1.0) < 1e-6);
		assert.ok(Math.abs(item.timeSpanDuration! - 3.0) < 1e-6);
	});

	test("patchRenderQueue can set custom time span matching Queue-Custom outer", () => {
		const raw = new Uint8Array(readFileSync(queuePath(1)));
		const customRaw = new Uint8Array(readFileSync(join(queueDir, "Queue-Custom.aep")));
		const project = parse(raw);
		const item = {
			...project.renderQueue[0]!,
			timeSpanType: "custom" as const,
			timeSpanStart: 1.0,
			timeSpanDuration: 3.0,
		};
		const patched = patchRenderQueue(raw, [item]);
		const again = parse(patched);
		assert.equal(again.renderQueue[0]!.timeSpanType, "custom");
		assert.ok(Math.abs(again.renderQueue[0]!.timeSpanStart! - 1.0) < 1e-6);
		assert.ok(Math.abs(again.renderQueue[0]!.timeSpanDuration! - 3.0) < 1e-6);

		const patchedOuter = outerLdat(patched);
		const aeOuter = outerLdat(customRaw);
		assert.deepEqual([...patchedOuter], [...aeOuter], "outer ldat must match AE-saved Custom");
	});

	test("patchRenderQueue can clear custom range back to workArea", () => {
		const raw = new Uint8Array(readFileSync(queuePath(1)));
		const project = parse(raw);
		const custom = patchRenderQueue(raw, [
			{
				...project.renderQueue[0]!,
				timeSpanType: "custom",
				timeSpanStart: 2.0,
				timeSpanDuration: 1.5,
			},
		]);
		const cleared = patchRenderQueue(custom, [
			{
				...project.renderQueue[0]!,
				timeSpanType: "workArea",
				timeSpanStart: null,
				timeSpanDuration: null,
			},
		]);
		const again = parse(cleared);
		assert.equal(again.renderQueue[0]!.timeSpanType, "workArea");
		assert.equal(again.renderQueue[0]!.timeSpanStart, null);
		assert.equal(again.renderQueue[0]!.timeSpanDuration, null);
	});

	test("generateRenderSegmentAeps writes custom spans and unique templates", async () => {
		const { generateRenderSegmentAeps } = await import("../src/generate/segments.js");
		const raw = new Uint8Array(readFileSync(queuePath(1)));
		const segs = generateRenderSegmentAeps(raw, [
			{ start: 1, duration: 3, outputFileTemplate: "seg_001.mp4" },
			{ start: 5, duration: 2, outputFileTemplate: "seg_002.mp4" },
		]);
		assert.equal(segs.length, 2);
		const a = parse(segs[0]!.data);
		const b = parse(segs[1]!.data);
		assert.equal(a.renderQueue.length, 1);
		assert.equal(a.renderQueue[0]!.timeSpanType, "custom");
		assert.ok(Math.abs(a.renderQueue[0]!.timeSpanStart! - 1) < 1e-6);
		assert.ok(Math.abs(a.renderQueue[0]!.timeSpanDuration! - 3) < 1e-6);
		assert.equal(a.renderQueue[0]!.outputModules[0]!.outputFileTemplate, "seg_001.mp4");
		assert.ok(Math.abs(b.renderQueue[0]!.timeSpanStart! - 5) < 1e-6);
		assert.equal(b.renderQueue[0]!.outputModules[0]!.outputFileTemplate, "seg_002.mp4");
	});
});
