import type { FootageItem } from "../ast/project.js";
import { parseOpti } from "../chunks/opti.js";
import { parseSspc } from "../chunks/sspc.js";
import { FOURCC } from "../fourcc.js";
import type { RifxChunk } from "../rifx/chunk.js";
import { chunkData, findByType, strContents } from "../rifx/chunk.js";

export function parseFootage(chunks: RifxChunk[], id: number, name: string, label: number): FootageItem {
	let source: FootageItem["source"] = { type: "Placeholder", width: 100, height: 100 };
	let width: number | null = null;
	let height: number | null = null;
	let duration: number | null = null;
	let frameRate: number | null = null;

	const sspcChunk = findByType(chunks, FOURCC.SSPC);
	if (sspcChunk) {
		try {
			const sspc = parseSspc(chunkData(sspcChunk));
			width = sspc.width;
			height = sspc.height;
			duration = sspc.duration;
			frameRate = sspc.frameRate;
		} catch {
			// keep defaults
		}
	}

	const optiChunk = findByType(chunks, FOURCC.OPTI);
	if (optiChunk) {
		try {
			const opti = parseOpti(chunkData(optiChunk));
			if (opti.assetType === "Soli" && opti.solidColor !== null) {
				source = {
					type: "Solid",
					color: opti.solidColor,
					width: opti.width ?? width ?? 100,
					height: opti.height ?? height ?? 100,
				};
			} else if (opti.assetType === "Pin ") {
				source = { type: "Placeholder", width: width ?? 100, height: height ?? 100 };
			}
		} catch {
			// keep defaults
		}
	}

	const alasChunk = findByType(chunks, FOURCC.ALAS);
	if (alasChunk) {
		const alasText = strContents(alasChunk);
		const filePath = parseAlasPath(alasText);
		if (filePath) {
			const parts = filePath.split(/[/\\]/);
			const fileName = parts[parts.length - 1] ?? filePath;
			const isStill = (duration ?? 0) === 0 || (frameRate ?? 0) === 0;
			source = { type: "File", filePath, fileName, isStill };
		}
	}

	return { id, name, label, source, width, height, duration, frameRate };
}

function parseAlasPath(text: string): string | null {
	const trimmed = text.replace(/\0/g, "").trim();
	if (trimmed.length === 0) return null;

	if (trimmed.startsWith("{")) {
		const fromFullpath = extractJsonString(trimmed, "fullpath");
		if (fromFullpath) return fromFullpath;
		const fromPath = extractJsonString(trimmed, "path");
		if (fromPath) return fromPath;
	}

	return trimmed;
}

function extractJsonString(json: string, key: string): string | null {
	const pattern = `"${key}"`;
	const keyPos = json.indexOf(pattern);
	if (keyPos < 0) return null;

	const afterKey = json.slice(keyPos + pattern.length);
	const colonIdx = afterKey.indexOf(":");
	if (colonIdx < 0) return null;

	const afterColon = afterKey.slice(colonIdx + 1).trimStart();
	if (!afterColon.startsWith('"')) return null;

	const valueEnd = afterColon.indexOf('"', 1);
	if (valueEnd < 0) return null;

	return afterColon.slice(1, valueEnd);
}
