import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface HeadData {
	aeVersionMajor: number;
	aeVersionMinor: number;
	aeVersionPatch: number;
	fileRevision: number;
}

export function parseHead(data: Uint8Array): HeadData {
	if (data.length < 20) {
		throw AepError.chunkParse(FOURCC.HEAD, `head too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: skip(4)
	// offset 4: u32 versionBits
	const versionBits = r.u32(4);

	const majorA = (versionBits >>> 26) & 0x1f;
	const majorB = (versionBits >>> 19) & 0x07;
	const minor = (versionBits >>> 15) & 0x0f;
	const patch = (versionBits >>> 11) & 0x0f;

	// offset 8: skip(10)
	// offset 18: u16 fileRevision
	const fileRevision = data.length >= 20 ? r.u16(18) : 0;

	return {
		aeVersionMajor: majorA * 8 + majorB,
		aeVersionMinor: minor,
		aeVersionPatch: patch,
		fileRevision,
	};
}
