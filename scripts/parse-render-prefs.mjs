import { readFileSync } from "fs";

const prefPath =
	process.env.APPDATA + "/Adobe/After Effects/26.3/Adobe After Effects 26.3 Prefs-indep-render.txt";
const pref = readFileSync(prefPath, "utf8");

const start = pref.indexOf('"Render Settings List"');
const eq = pref.indexOf("=", start);
let i = eq + 1;
while (pref[i] === " " || pref[i] === "\t") i++;

const bytes = [];
while (i < pref.length) {
	const c = pref[i];
	if (c === "\r" || c === "\n" || c === "\t" || c === " ") {
		i++;
		continue;
	}
	if (c === "\\") {
		i++;
		continue;
	}
	if (c === '"') {
		i++;
		let s = "";
		while (i < pref.length && pref[i] !== '"') {
			s += pref[i++];
		}
		if (pref[i] === '"') i++;
		for (const ch of s) bytes.push(ch.charCodeAt(0) & 0xff);
		bytes.push(0); // null terminator implied by AE prefs format? check
		// Looking at file: "Best Settings"000000 — quotes wrap the string, then hex zeros continue.
		// The quotes are NOT part of binary; string chars are raw. Need null after string in binary.
		// Actually in the file: 00"Best Settings"000000 — so there's already a 00 before the quote
		// from hex, and after closing quote hex continues with 00. So we should NOT add extra null
		// if next hex provides it. Roll back the push(0) — the string itself has no trailing null
		// in the quoted section; the following hex `00` is the null.
		bytes.pop(); // remove the null we added
		continue;
	}
	if (/[0-9A-Fa-f]/.test(c) && /[0-9A-Fa-f]/.test(pref[i + 1])) {
		bytes.push(parseInt(pref.slice(i, i + 2), 16));
		i += 2;
		continue;
	}
	break;
}

const buf = Buffer.from(bytes);
console.log("blob length", buf.length);
const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
const count = v.getUint32(8, false);
const stride = v.getUint32(16, false);
console.log("count", count, "stride", stride, "header+records", 52 + count * stride);

function cstr(data, offset) {
	let end = offset;
	while (end < data.length && data[end] !== 0) end++;
	return Buffer.from(data.subarray(offset, end)).toString("utf8");
}

for (let r = 0; r < count; r++) {
	const off = 52 + r * stride;
	if (off + 64 > buf.length) {
		console.log("OOB", r, off);
		break;
	}
	const rec = buf.subarray(off, off + stride);
	const rv = new DataView(rec.buffer, rec.byteOffset, rec.byteLength);
	const name = cstr(rec, 90);
	console.log(`\n=== [${r}] "${name}" len=${rec.length} ===`);
	console.log(
		`  @0=${rv.getUint32(0, false).toString(16)} @8=${rv.getUint32(8, false)} @16u16=${rv.getUint16(16, false)} @44=${rv.getUint16(44, false)} q=${rv.getUint16(56, false)} res=${rv.getUint16(58, false)}x${rv.getUint16(60, false)}`,
	);

	for (let j = 0; j < 90; j += 2) {
		const u = rv.getUint16(j, false);
		if (u) console.log(`  u16@${j}=${u}`);
	}

	// scan for plausible time rationals past the name field
	for (let j = 100; j <= Math.min(stride, rec.length) - 8; j += 4) {
		const a = rv.getInt32(j, false);
		const b = rv.getUint32(j + 4, false);
		if (b > 0 && b <= 120000 && Math.abs(a) < 1_000_000 && a !== 0 && a !== -1) {
			const t = a / b;
			if (t > 0 && t <= 7200) console.log(`  time? @${j}: ${a}/${b}=${t}`);
		}
	}

	// show any non-zero after offset 200
	const nz = [];
	for (let j = 200; j < rec.length; j++) if (rec[j] !== 0) nz.push(j);
	if (nz.length) {
		console.log(
			`  nonzero after 200: count=${nz.length} first=${nz[0]} last=${nz[nz.length - 1]}`,
		);
		const s = Math.max(0, nz[0] - 4);
		const e = Math.min(rec.length, nz[0] + 32);
		console.log(
			`  around first: @${s}`,
			[...rec.subarray(s, e)].map((b) => b.toString(16).padStart(2, "0")).join(" "),
		);
	}
}
