import { Reader } from "../reader.js";

export interface NmHdData {
	time: number;
	duration: number;
}

export function parseNmhd(data: Uint8Array): NmHdData {
	if (data.length < 24) {
		return { time: 0.0, duration: 0.0 };
	}

	const r = new Reader(data);

	// offset 0: skip(4)
	// offset 4: s32 timeDividend
	const timeDividend = r.i32(4);
	// offset 8: u32 timeDivisor
	const timeDivisor = r.u32(8);
	// offset 12: u32 durationDividend
	const durationDividend = r.u32(12);
	// offset 16: u32 durationDivisor
	const durationDivisor = r.u32(16);

	const time = timeDivisor > 0 ? timeDividend / timeDivisor : 0.0;
	const duration = durationDivisor > 0 ? durationDividend / durationDivisor : 0.0;

	return { time, duration };
}
