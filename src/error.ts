export class AepError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "AepError";
	}

	static invalidHeader(found: string): AepError {
		return new AepError(`invalid RIFX header: expected 'RIFX', got '${found}'`);
	}

	static invalidFormat(found: string): AepError {
		return new AepError(`invalid format identifier: expected 'Egg!', got '${found}'`);
	}

	static unexpectedEof(offset: number, needed: number): AepError {
		return new AepError(`unexpected end of data at offset ${offset}, needed ${needed} bytes`);
	}

	static chunkParse(fourcc: string, message: string): AepError {
		return new AepError(`chunk parse error in ${fourcc}: ${message}`);
	}
}
