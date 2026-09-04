import { stat } from "node:fs/promises";
import path from "node:path";
import { collectImages, hashFile } from "./hash.ts";

export interface ManifestEntry {
  path: string;
  hash: string;
  bytes: number;
  ext: string;
}

export interface Manifest {
  version: number;
  base: string;
  count: number;
  entries: ManifestEntry[];
}

export interface ManifestDiff {
  added: string[];
  removed: string[];
  changed: string[];
}

export const MANIFEST_VERSION = 1;

export async function buildManifest(root: string, base: string): Promise<Manifest> {
  const absoluteRoot = path.resolve(root);
  const files = await collectImages(absoluteRoot);
  const entries: ManifestEntry[] = [];
  for (const file of files) {
    const info = await stat(file);
    const hash = await hashFile(file);
    const relative = path.relative(absoluteRoot, file).split(path.sep).join("/");
    entries.push({
      path: base ? `${base}/${relative}` : relative,
      hash,
      bytes: info.size,
      ext: path.extname(file).toLowerCase(),
    });
  }
  entries.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0));
  return { version: MANIFEST_VERSION, base, count: entries.length, entries };
}

export function serializeManifest(manifest: Manifest, pretty: boolean): string {
  const text = pretty ? JSON.stringify(manifest, null, 2) : JSON.stringify(manifest);
  return `${text}\n`;
}

export function diffManifests(previous: Manifest, next: Manifest): ManifestDiff {
  const before = new Map(previous.entries.map((entry) => [entry.path, entry.hash]));
  const after = new Map(next.entries.map((entry) => [entry.path, entry.hash]));
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  for (const [key, hash] of after) {
    if (!before.has(key)) {
      added.push(key);
    } else if (before.get(key) !== hash) {
      changed.push(key);
    }
  }
  for (const key of before.keys()) {
    if (!after.has(key)) {
      removed.push(key);
    }
  }
  return { added, removed, changed };
}

export function parseManifest(raw: string): Manifest {
  const data = JSON.parse(raw) as Partial<Manifest>;
  if (data.version !== MANIFEST_VERSION || !Array.isArray(data.entries)) {
    throw new Error("manifest does not match version 1 layout");
  }
  return {
    version: MANIFEST_VERSION,
    base: typeof data.base === "string" ? data.base : "",
    count: data.entries.length,
    entries: data.entries,
  };
}
