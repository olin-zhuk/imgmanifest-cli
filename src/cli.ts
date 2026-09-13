#!/usr/bin/env node
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildManifest, diffManifests, parseManifest, serializeManifest, type Manifest } from "./manifest.ts";

export interface CliOptions {
  source: string;
  out: string;
  base: string;
  pretty: boolean;
  check: boolean;
}

const USAGE = "usage: imgmanifest <dir> [--out manifest.json] [--base /img] [--pretty] [--check]";

export function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = { source: "", out: "manifest.json", base: "", pretty: false, check: false };
  const positional: string[] = [];
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--out") {
      options.out = argv[index + 1] ?? options.out;
      index += 1;
    } else if (arg === "--base") {
      options.base = argv[index + 1] ?? options.base;
      index += 1;
    } else if (arg === "--pretty") {
      options.pretty = true;
    } else if (arg === "--check") {
      options.check = true;
    } else if (arg === "-h" || arg === "--help") {
      throw new Error(USAGE);
    } else if (arg.startsWith("-")) {
      throw new Error(`unknown flag: ${arg}`);
    } else {
      positional.push(arg);
    }
  }
  if (positional.length !== 1) {
    throw new Error(USAGE);
  }
  options.source = positional[0];
  return options;
}

function trimSlashes(value: string): string {
  return value.replace(/^\/+/, "").replace(/\/+$/, "");
}

export async function run(argv: string[]): Promise<number> {
  const options = parseArgs(argv);
  const manifest = await buildManifest(options.source, trimSlashes(options.base));
  if (!options.check) {
    await writeFile(options.out, serializeManifest(manifest, options.pretty), "utf8");
    process.stdout.write(`wrote ${manifest.count} entries to ${options.out}\n`);
    return 0;
  }
  let previous: Manifest;
  try {
    previous = parseManifest(await readFile(options.out, "utf8"));
  } catch {
    process.stderr.write(`cannot read an existing manifest at ${options.out}\n`);
    return 1;
  }
  const diff = diffManifests(previous, manifest);
  for (const item of diff.added) process.stdout.write(`added   ${item}\n`);
  for (const item of diff.changed) process.stdout.write(`changed ${item}\n`);
  for (const item of diff.removed) process.stdout.write(`removed ${item}\n`);
  if (diff.added.length + diff.changed.length + diff.removed.length === 0) {
    process.stdout.write("manifest is up to date\n");
    return 0;
  }
  return 3;
}

const invokedDirectly =
  process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  run(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
      process.exitCode = 2;
    });
}
