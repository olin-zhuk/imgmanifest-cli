# imgmanifest-cli

Browsers cache images by URL, so swapping `hero.png` in place leaves stale copies in the wild. This tool walks an image directory, hashes every file with sha256, and writes a manifest your templates can read to build versioned URLs.

## What it does

- Recursively collects `.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`, and `.svg` files.
- Hashes each file with sha256 and records its byte size and extension.
- Sorts entries by path so two runs over the same tree produce identical output.
- An optional `--base` prefix turns `hero.png` into `/img/hero.png` in the manifest.
- `--check` compares against the manifest on disk and reports drift instead of writing.

## Usage

```sh
git clone https://github.com/olin-zhuk/imgmanifest-cli.git
cd imgmanifest-cli
node --experimental-strip-types src/cli.ts public/img --out manifest.json --base /img --pretty
```

Output is a small JSON document:

```json
{
  "version": 1,
  "base": "/img",
  "count": 2,
  "entries": [
    { "path": "/img/hero.png", "hash": "9f2c...", "bytes": 20481, "ext": ".png" }
  ]
}
```

## Edge cases worth knowing

- Symlinked directories are not followed; only real files under the root are hashed.
- An empty directory still writes a manifest with `count: 0`.
- `--check` exits `3` when anything was added, changed, or removed, and `1` when the old manifest is unreadable.
- Missing flags or a wrong number of positional arguments exit `2` with the usage line.

## Limitations

- No watch mode; rerun the command after assets change.
- Hashes are content-only, so renaming a file counts as a remove plus an add.

## Tests

```sh
npm test
```
