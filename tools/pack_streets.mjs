// Packs the road surfaces in street.json, after build_streets.py: usage: node tools/pack_streets.mjs public/data [more folders]
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { pack, unpack } from "../src/data/packStreet.ts";

const numbers = (Type, text) => new Type(Uint8Array.from(Buffer.from(text, "base64")).buffer);
for (const folder of process.argv.slice(2)) {
  const path = join(folder, "street.json"), street = JSON.parse(readFileSync(path, "utf8")), before = gzipSync(readFileSync(path)).length;
  for (const [kind, blocks] of Object.entries(street.surfaces)) {
    if (typeof blocks === "string") continue;
    const surface = blocks.map(({ xz, index }) => ({ xz: numbers(Int16Array, xz), index: numbers(Uint16Array, index) }));
    street.surfaces[kind] = pack(surface);
    // What the map reads has to be exactly what was there.
    const same = unpack(street.surfaces[kind]).every((block, i) => Buffer.from(block.xz.buffer).equals(Buffer.from(surface[i].xz.buffer)) && Buffer.from(block.index.buffer).equals(Buffer.from(surface[i].index.buffer)));
    if (!same) throw new Error(`${path}: ${kind} came back different`);
  }
  writeFileSync(path, JSON.stringify(street));
  console.log(path, statSync(path).size, "bytes, on the way", before, "->", gzipSync(readFileSync(path)).length);
}
