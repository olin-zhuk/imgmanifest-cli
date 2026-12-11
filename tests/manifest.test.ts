import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { buildManifest, diffManifests, parseManifest, serializeManifest } from "../src/manifest.ts";
import { parseArgs, run } from "../src/cli.ts";

async function makeTree(): Promise<string> {
  const root = await mkdtemp(path.join(tmpdir(), "imgmanifest-"));
  await mkdir(path.join(root, "icons"), { recursive: true });
  await writeFile(path.join(root, "hero.png"), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x01]));
  await writeFile(path.join(root, "icons", "star.svg"), "<svg xmlns=\"http://www.w3.org/2000/svg\"/>");
  await writeFile(path.join(root, "notes.txt"), "not an image");
  return root;
}

test("collects only image files and sorts by path", async () => {
  const root = await makeTree();
  try {
    const manifest = await buildManifest(root, "");
    assert.equal(manifest.count, 2);
    assert.deepEqual(manifest.entries.map((entry) => entry.path), ["hero.png", "icons/star.svg"]);
    assert.equal(manifest.entries[0].ext, ".png");
    assert.ok(manifest.entries[0].bytes > 0);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("hashing is stable across runs and honours the base prefix", async () => {
  const root = await makeTree();
  try {
    const first = await buildManifest(root, "img");
    const second = await buildManifest(root, "img");
    assert.deepEqual(first.entries, second.entries);
    assert.equal(first.entries[0].path, "img/hero.png");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("diff reports added, changed, and removed entries", () => {
  const before = {
    version: 1,
    base: "",
    count: 2,
    entries: [
      { path: "a.png", hash: "aaa", bytes: 1, ext: ".png" },
      { path: "b.png", hash: "bbb", bytes: 1, ext: ".png" },
    ],
  };
  const after = {
    version: 1,
    base: "",
    count: 2,
    entries: [
      { path: "b.png", hash: "b2b", bytes: 1, ext: ".png" },
      { path: "c.png", hash: "ccc", bytes: 1, ext: ".png" },
    ],
  };
  const diff = diffManifests(before, after);
  assert.deepEqual(diff.added, ["c.png"]);
  assert.deepEqual(diff.changed, ["b.png"]);
  assert.deepEqual(diff.removed, ["a.png"]);
});

test("serialized manifest parses back to the same entries", async () => {
  const root = await makeTree();
  try {
    const manifest = await buildManifest(root, "img");
    const restored = parseManifest(serializeManifest(manifest, true));
    assert.deepEqual(restored.entries, manifest.entries);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("parseManifest rejects unknown versions", () => {
  assert.throws(() => parseManifest(JSON.stringify({ version: 9, entries: [] })), /version 1/);
});

test("parseArgs reads flags and one positional directory", () => {
  const options = parseArgs(["public/img", "--out", "m.json", "--base", "/img", "--pretty", "--check"]);
  assert.equal(options.source, "public/img");
  assert.equal(options.out, "m.json");
  assert.equal(options.base, "/img");
  assert.equal(options.pretty, true);
  assert.equal(options.check, true);
  assert.throws(() => parseArgs([]), /usage/);
});

test("check mode returns 1 when the manifest is missing", async () => {
  const root = await makeTree();
  try {
    const code = await run([root, "--out", path.join(root, "absent.json"), "--check"]);
    assert.equal(code, 1);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
