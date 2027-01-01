/** One kind of number per corner: size 3 for a place, a direction or a colour, 4 for a look. */
export interface Sheet { array: Float32Array; size: number }

/** Corners are the same only when all their numbers, in all sheets, are the same to 0.0001. The triangles keep their order. The input is not changed. */
export function weld(sheets: Readonly<Record<string, Sheet>>): { sheets: Record<string, Sheet>; index: Uint16Array | Uint32Array } {
  const names = Object.keys(sheets), sizes = names.map((name) => sheets[name].size);
  const corners = sizes.length === 0 ? 0 : sheets[names[0]].array.length / sizes[0];
  const width = sizes.reduce((sum, size) => sum + size, 0);
  // Every number as a whole number of 0.0001, so corners are compared as numbers and never as text.
  const quantised = new Int32Array(corners * width);
  for (let s = 0, at = 0; s < names.length; at += sizes[s], s++) {
    const { array, size } = sheets[names[s]];
    for (let i = 0; i < corners; i++) for (let j = 0; j < size; j++) quantised[i * width + at + j] = Math.round(array[i * size + j] * 10000) || 0;
  }
  const index = new Uint32Array(corners), buckets = new Map<number, number[]>(), kept: number[] = [];
  for (let i = 0; i < corners; i++) {
    let hash = 0x811c9dc5;
    for (let j = 0; j < width; j++) hash = Math.imul(hash ^ quantised[i * width + j], 16777619);
    hash >>>= 0;
    let found = -1;
    const bucket = buckets.get(hash);
    if (bucket !== undefined) for (const other of bucket) {
      const rep = kept[other];
      let same = true;
      for (let j = 0; j < width; j++) if (quantised[rep * width + j] !== quantised[i * width + j]) { same = false; break; }
      if (same) { found = other; break; }
    }
    if (found < 0) { found = kept.length; kept.push(i); if (bucket === undefined) buckets.set(hash, [found]); else bucket.push(found); }
    index[i] = found;
  }
  const welded: Record<string, Sheet> = {};
  for (const name of names) {
    const { array, size } = sheets[name], out = new Float32Array(kept.length * size);
    for (let u = 0; u < kept.length; u++) for (let j = 0; j < size; j++) out[u * size + j] = array[kept[u] * size + j];
    welded[name] = { array: out, size };
  }
  return { sheets: welded, index: kept.length <= 65535 ? Uint16Array.from(index) : index };
}
