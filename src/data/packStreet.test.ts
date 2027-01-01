import { describe, expect, it } from "vitest";
import { pack, unpack, type Block } from "./packStreet";

const same = (blocks: readonly Block[]): void => { expect(unpack(pack(blocks))).toEqual(blocks); };

describe("packed road surfaces", () => {
  it("come back exactly as they were", () => {
    same([]);
    same([{ xz: new Int16Array([]), index: new Uint16Array([]) }, { xz: Int16Array.of(-32768, 32767, 32767, -32768, 0, -1), index: Uint16Array.of(0, 65535, 1, 65534, 2, 0) }]);
    let seed = 7;
    const random = (): number => (seed = (seed * 48271) % 2147483647);
    same(Array.from({ length: 40 }, () => ({ xz: Int16Array.from({ length: 2 * (random() % 300) }, () => random() & 65535), index: Uint16Array.from({ length: 3 * (random() % 200) }, () => random() & 65535) })));
  });

  it("say so when a file was cut short", () => {
    const text = pack([{ xz: Int16Array.of(1, 2, 3, 4, 5, 6), index: Uint16Array.of(0, 1, 2) }]);
    expect(() => unpack(text.slice(0, 16))).toThrow();
  });
});
