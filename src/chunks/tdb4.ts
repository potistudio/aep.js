import { AepError } from "../error.js";
import { FOURCC } from "../fourcc.js";
import { Reader } from "../reader.js";

export interface Tdb4Data {
	dimensions: number;
	isSpatial: boolean;
	isStatic: boolean;
	noValue: boolean;
	isVector: boolean;
	isInteger: boolean;
	isColor: boolean;
	animated: boolean;
	expressionEnabled: boolean;
}

export function parseTdb4(data: Uint8Array): Tdb4Data {
	if (data.length < 70) {
		throw AepError.chunkParse(FOURCC.TDB4, `tdb4 too short: ${data.length} bytes`);
	}

	const r = new Reader(data);

	// offset 0: skip(2)
	// offset 2: u16 dimensions
	const dimensions = r.u16(2);
	// offset 4: skip(1)
	// offset 5: flagByte
	const flagByte = r.u8(5);
	const isSpatial = (flagByte & 0x08) !== 0;
	const isStatic = (flagByte & 0x01) !== 0;

	// offset 57: ctrlByte1
	const noValue = data.length > 57 ? (r.u8(57) & 0x01) !== 0 : false;

	// offset 59: ctrlByte2
	let isVector = false;
	let isInteger = false;
	let isColor = false;
	if (data.length > 59) {
		const cb2 = r.u8(59);
		isVector = (cb2 & 0x08) !== 0;
		isInteger = (cb2 & 0x04) !== 0;
		isColor = (cb2 & 0x01) !== 0;
	}

	// offset 68: u8 animated
	const animated = data.length > 68 ? r.u8(68) !== 0 : false;

	// offset 119: exprByte (expressionDisabled bit inverted)
	const expressionEnabled = data.length > 119 ? (r.u8(119) & 0x01) === 0 : false;

	return { dimensions, isSpatial, isStatic, noValue, isVector, isInteger, isColor, animated, expressionEnabled };
}
