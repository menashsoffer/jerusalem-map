/** Corners as x, z, x, z in steps of the file, and three numbers of corners for each triangle. */
export interface Block { xz: Int16Array; index: Uint16Array<ArrayBuffer> }

const wrap16 = (value: number): number => (value << 16) >> 16;
const zigzag = (value: number): number => (value << 1) ^ (value >> 31);
const unzigzag = (value: number): number => (value >>> 1) ^ -(value & 1);
const u16 = (bytes: Uint8Array, at: number, value?: number): number => {
  if (at + 1 >= bytes.length) throw new Error("Packed street data ends too soon");
  if (value === undefined) return bytes[at] | (bytes[at + 1] << 8);
  if (value > 65535) throw new Error("A street block count exceeds 65535");
  bytes[at] = value & 255; bytes[at + 1] = (value >> 8) & 255; return 0;
};
const b64 = (bytes: Uint8Array): string => { let s = ""; for (const b of bytes) s += String.fromCharCode(b); return btoa(s); };
const unb64 = (text: string): Uint8Array => { const s = atob(text), bytes = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bytes[i] = s.charCodeAt(i); return bytes; };

const deltas = (samples: ArrayLike<number>, stride: number): number[] => {
  const values: number[] = [], previous = [0, 0];
  for (let i = 0; i < samples.length; i++) {
    const current = wrap16(samples[i]), axis = i % stride;
    values.push(zigzag(wrap16(current - previous[axis]))); previous[axis] = current;
  }
  return values;
};
const undeltas = (values: readonly number[], stride: number, signed: boolean): number[] => {
  const samples: number[] = [], previous = [0, 0];
  for (let i = 0; i < values.length; i++) {
    previous[i % stride] = wrap16(previous[i % stride] + unzigzag(values[i]));
    samples.push(signed ? previous[i % stride] : previous[i % stride] & 65535);
  }
  return samples;
};
const plane = (bytes: Uint8Array, at: number, n: number, values: readonly number[], write: boolean): number[] => {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (write) { bytes[at + i] = values[i] & 255; bytes[at + n + i] = values[i] >> 8; }
    else out.push(bytes[at + i] | (bytes[at + n + i] << 8));
  }
  return out;
};

/** Text that fits in JSON as it is and that gzip makes small. */
export const pack = (blocks: readonly Block[]): string => {
  let xzCount = 0, indexCount = 0;
  for (const block of blocks) { xzCount += block.xz.length; indexCount += block.index.length; }
  const bytes = new Uint8Array(2 + blocks.length * 4 + (xzCount + indexCount) * 2), xzValues: number[] = [], indexValues: number[] = [];
  u16(bytes, 0, blocks.length);
  let at = 2;
  for (const block of blocks) {
    u16(bytes, at, block.xz.length); u16(bytes, at + 2, block.index.length); at += 4;
    for (const value of deltas(block.xz, 2)) xzValues.push(value);
    for (const value of deltas(block.index, 1)) indexValues.push(value);
  }
  plane(bytes, at, xzCount, xzValues, true); plane(bytes, at + xzCount * 2, indexCount, indexValues, true);
  return b64(bytes);
};

export const unpack = (text: string): Block[] => {
  const bytes = unb64(text), count = u16(bytes, 0), lens: number[][] = [], blocks: Block[] = [];
  let at = 2, xzCount = 0, indexCount = 0;
  for (let i = 0; i < count; i++) { lens.push([u16(bytes, at), u16(bytes, at + 2)]); if (lens[i][0] % 2 || lens[i][1] % 3) throw new Error("A street block ends in the middle of a corner"); xzCount += lens[i][0]; indexCount += lens[i][1]; at += 4; }
  if (at + (xzCount + indexCount) * 2 !== bytes.length) throw new Error("Packed street data has another length than it says");
  const xzPlane = plane(bytes, at, xzCount, [], false), indexPlane = plane(bytes, at + xzCount * 2, indexCount, [], false);
  let xzAt = 0, indexAt = 0;
  for (const [xzLen, indexLen] of lens) {
    blocks.push({ xz: Int16Array.from(undeltas(xzPlane.slice(xzAt, xzAt + xzLen), 2, true)), index: Uint16Array.from(undeltas(indexPlane.slice(indexAt, indexAt + indexLen), 1, false)) });
    if (blocks[blocks.length - 1].index.some((corner) => corner * 2 >= xzLen)) throw new Error("A street triangle points at a corner that is not there");
    xzAt += xzLen; indexAt += indexLen;
  }
  return blocks;
};
