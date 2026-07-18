/** AE A_Time — seconds = value / scale. */
export interface AeTime {
	value: number;
	scale: number;
}

/**
 * Render Settings Time Span type.
 *
 * AE 実測 (Queue-1 Work Area vs Queue-Custom):
 * - outer u16 @16 は **どちらも 3 のまま**（Time Span 種別ではない）
 * - 種別は outer u8 **@2149**:
 *   - 1 = Work Area Only（Queue-1）
 *   - 2 = Custom（Queue-Custom）
 *   - 0 = Length of Comp（推定・prefs と整合）
 * - Custom 時は outer @20 に A_Time×3、かつ @2141 = 1
 */
export type TimeSpanType = "custom" | "comp" | "layer" | "workArea";

/** outer ldat u8 @2149 — Time Span 種別 */
export const TIME_SPAN_TYPE_AT = 2149;

/** outer ldat u8 @2141 — Custom 時間有効フラグ（Custom 時 1） */
export const TIME_SPAN_CUSTOM_FLAG_AT = 2141;

export const TIME_SPAN_TYPE = {
	comp: 0,
	workArea: 1,
	custom: 2,
	/** UI に Length of Layer が無い現行 AE では未確認。予約。 */
	layer: 3,
} as const satisfies Record<TimeSpanType, number>;

/** Outer Render Settings ldat: custom start/end/duration A_Time block. */
export const OUTER_CUSTOM_TIME_OFFSET = 20;

export function timeSpanTypeFromRaw(raw: number): TimeSpanType {
	switch (raw) {
		case TIME_SPAN_TYPE.custom:
			return "custom";
		case TIME_SPAN_TYPE.comp:
			return "comp";
		case TIME_SPAN_TYPE.layer:
			return "layer";
		case TIME_SPAN_TYPE.workArea:
			return "workArea";
		default:
			return "workArea";
	}
}

export function timeSpanTypeToRaw(type: TimeSpanType): number {
	return TIME_SPAN_TYPE[type];
}

export function aeTimeToSeconds(t: AeTime): number | null {
	if (t.scale <= 0) return null;
	return t.value / t.scale;
}

export function secondsToAeTime(seconds: number, scale: number): AeTime {
	const s = scale > 0 ? Math.round(scale) : 30;
	return { value: Math.round(seconds * s), scale: s };
}

function readAeTime(view: DataView, offset: number): AeTime {
	return { value: view.getInt32(offset, false), scale: view.getUint32(offset + 4, false) };
}

function writeAeTime(view: DataView, offset: number, t: AeTime): void {
	view.setInt32(offset, t.value, false);
	view.setUint32(offset + 4, t.scale, false);
}

/** True when outer @20..43 is all zeros (no custom range stored). */
export function isOuterCustomTimeClear(data: Uint8Array, offset = OUTER_CUSTOM_TIME_OFFSET): boolean {
	if (data.length < offset + 24) return true;
	for (let i = 0; i < 24; i++) {
		if (data[offset + i] !== 0) return false;
	}
	return true;
}

/**
 * Custom range in outer ldat @20 (24 bytes):
 *   A_Time start    @20
 *   A_Time duration @28  ← end ではない（Queue-Custom 実測）
 *   A_Time duration @36  ← 同上の複製
 *
 * UI の End は start+duration の最終フレーム（≈ start+duration − 1/fps）。
 */
export function parseOuterCustomTimeRange(
	data: Uint8Array,
): { start: number; duration: number; end: number } | null {
	if (data.length < OUTER_CUSTOM_TIME_OFFSET + 24 || isOuterCustomTimeClear(data)) return null;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const startT = readAeTime(view, OUTER_CUSTOM_TIME_OFFSET);
	const midT = readAeTime(view, OUTER_CUSTOM_TIME_OFFSET + 8);
	const durT = readAeTime(view, OUTER_CUSTOM_TIME_OFFSET + 16);

	const start = aeTimeToSeconds(startT);
	const mid = aeTimeToSeconds(midT);
	const duration = aeTimeToSeconds(durT) ?? mid;

	if (start === null || duration === null || duration < 0) return null;
	return { start, duration, end: start + duration };
}

export function writeOuterCustomTimeRange(
	data: Uint8Array,
	startSec: number,
	durationSec: number,
	scale: number,
): void {
	if (data.length < OUTER_CUSTOM_TIME_OFFSET + 24) return;
	const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
	const start = secondsToAeTime(startSec, scale);
	const duration = secondsToAeTime(durationSec, scale);
	writeAeTime(view, OUTER_CUSTOM_TIME_OFFSET, start);
	writeAeTime(view, OUTER_CUSTOM_TIME_OFFSET + 8, duration);
	writeAeTime(view, OUTER_CUSTOM_TIME_OFFSET + 16, duration);
}

export function clearOuterCustomTimeRange(data: Uint8Array): void {
	if (data.length >= OUTER_CUSTOM_TIME_OFFSET + 24) {
		data.fill(0, OUTER_CUSTOM_TIME_OFFSET, OUTER_CUSTOM_TIME_OFFSET + 24);
	}
}

/** Read Time Span type from outer ldat (@2149 + custom times). */
export function readOuterTimeSpanType(data: Uint8Array): TimeSpanType {
	if (data.length > TIME_SPAN_TYPE_AT) {
		return timeSpanTypeFromRaw(data[TIME_SPAN_TYPE_AT]!);
	}
	// Fallback: non-zero custom block ⇒ custom
	if (!isOuterCustomTimeClear(data)) return "custom";
	return "workArea";
}

/** Write Time Span type flags (@2141 / @2149). Does not touch @16. */
export function writeOuterTimeSpanType(data: Uint8Array, type: TimeSpanType): void {
	if (data.length > TIME_SPAN_TYPE_AT) {
		data[TIME_SPAN_TYPE_AT] = timeSpanTypeToRaw(type);
	}
	if (data.length > TIME_SPAN_CUSTOM_FLAG_AT) {
		data[TIME_SPAN_CUSTOM_FLAG_AT] = type === "custom" ? 1 : 0;
	}
}
