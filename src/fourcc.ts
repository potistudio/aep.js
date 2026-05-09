export type FourCC = string;

export const FOURCC = {
	ALAS: "alas",
	CDAT: "cdat",
	CDRP: "cdrp",
	CDTA: "cdta",
	EGG: "Egg!",
	FNAM: "fnam",
	FOLD: "Fold",
	HEAD: "head",
	IDTA: "idta",
	ITEM: "Item",
	LAYR: "Layr",
	LDAT: "ldat",
	LDTA: "ldta",
	LHD3: "lhd3",
	LIST: "LIST",
	LIST_LOWER: "list",
	NMHD: "NmHd",
	NNHD: "nnhd",
	OPTI: "opti",
	RIFX: "RIFX",
	SFDR: "Sfdr",
	SSPC: "sspc",
	TDB4: "tdb4",
	TDBS: "tdbs",
	TDGP: "tdgp",
	TDMN: "tdmn",
	TDSB: "tdsb",
	TDSN: "tdsn",
	UTF8: "Utf8",
} as const;

export function readFourCC(data: Uint8Array, offset: number): FourCC {
	return String.fromCharCode(data[offset] ?? 0, data[offset + 1] ?? 0, data[offset + 2] ?? 0, data[offset + 3] ?? 0);
}
