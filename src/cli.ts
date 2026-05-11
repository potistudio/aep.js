#!/usr/bin/env node
import { readFileSync, writeFileSync } from "node:fs";
import { extname, resolve } from "node:path";
import type { Project } from "./ast/project.js";
import { parse } from "./index.js";

const HELP = `\
aep2json — convert After Effects project files to JSON

Usage:
  aep2json [options] <input.aep> [output.json]

Options:
  -o, --output <path>   Write output to file (default: stdout)
  --indent <n>          JSON indentation spaces (default: 2, 0 = minified)
  --no-xmp              Exclude XMP metadata from output
  -h, --help            Show this help

Examples:
  aep2json project.aep
  aep2json project.aep project.json
  aep2json -o out.json project.aep
  aep2json --indent 0 project.aep | gzip > project.json.gz
`;

function projectToPlain(project: Project, includeXmp: boolean): unknown {
	return {
		aeVersion: project.aeVersion,
		fileRevision: project.fileRevision,
		compositionIds: project.compositionIds,
		footageIds: project.footageIds,
		xmp: includeXmp ? project.xmp : undefined,
		items: Array.from(project.items.values()),
		renderQueue: project.renderQueue,
	};
}

function parseArgs(argv: string[]): {
	input: string;
	output: string | null;
	indent: number;
	includeXmp: boolean;
} {
	const args = argv.slice(2);
	let input: string | null = null;
	let output: string | null = null;
	let indent = 2;
	let includeXmp = true;

	for (let i = 0; i < args.length; i++) {
		const arg = args[i];
		if (arg === undefined) continue;
		if (arg === "-h" || arg === "--help") {
			process.stdout.write(HELP);
			process.exit(0);
		} else if (arg === "-o" || arg === "--output") {
			const next = args[++i];
			if (!next) {
				process.stderr.write(`error: ${arg} requires a path argument\n`);
				process.exit(1);
			}
			output = next;
		} else if (arg === "--indent") {
			const next = args[++i];
			const n = Number(next);
			if (!next || Number.isNaN(n) || n < 0) {
				process.stderr.write(`error: --indent requires a non-negative integer\n`);
				process.exit(1);
			}
			indent = n;
		} else if (arg === "--no-xmp") {
			includeXmp = false;
		} else if (!arg.startsWith("-")) {
			if (input === null) {
				input = arg;
			} else if (output === null) {
				output = arg;
			} else {
				process.stderr.write(`error: unexpected argument: ${arg}\n`);
				process.exit(1);
			}
		} else {
			process.stderr.write(`error: unknown option: ${arg}\n`);
			process.exit(1);
		}
	}

	if (input === null) {
		process.stderr.write(HELP);
		process.exit(1);
	}

	if (extname(input).toLowerCase() !== ".aep") {
		process.stderr.write(`warning: input does not have .aep extension: ${input}\n`);
	}

	return { input, output, indent, includeXmp };
}

function main(): void {
	const { input, output, indent, includeXmp } = parseArgs(process.argv);

	let data: Uint8Array;
	try {
		data = new Uint8Array(readFileSync(resolve(input)));
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		process.stderr.write(`error: cannot read file: ${msg}\n`);
		process.exit(1);
	}

	let project: ReturnType<typeof parse>;
	try {
		project = parse(data);
	} catch (err) {
		const msg = err instanceof Error ? err.message : String(err);
		process.stderr.write(`error: failed to parse .aep: ${msg}\n`);
		process.exit(1);
	}

	const plain = projectToPlain(project, includeXmp);
	const json = JSON.stringify(plain, null, indent > 0 ? indent : undefined);

	if (output !== null) {
		try {
			writeFileSync(resolve(output), `${json}\n`, "utf8");
		} catch (err) {
			const msg = err instanceof Error ? err.message : String(err);
			process.stderr.write(`error: cannot write output: ${msg}\n`);
			process.exit(1);
		}
	} else {
		process.stdout.write(`${json}\n`);
	}
}

main();
