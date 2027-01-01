import { afterEach, describe, expect, it, vi } from "vitest";
import { fromLink, shareLink, toLink, type Seen } from "./viewLink";

const ID = "2ac62683-bd9d-4607-b23f-2e99d357a466";
const VIEWS: readonly Seen[] = [
  { x: 12.34, z: -567.8, distance: 420, yaw: 1.234, tilt: 0.61 },
  { x: -1297, z: 1346, distance: 9, yaw: -3.14, tilt: 1.4, building: ID, light: "sunset" },
  { x: 0, z: 0, distance: 2300, yaw: 7, tilt: 0.02, light: "now" },
  { x: -1296.96, z: -1213.94, distance: 1, yaw: 2, tilt: -0.59, building: `${ID}/2`, light: 18.25 },
  { x: 5, z: 5, distance: 100, yaw: 0, tilt: 1, light: 0 },
];

describe("a link to a view", () => {
  it("comes back the same, short and with nothing but the place and the view", () => {
    for (const seen of VIEWS) {
      const link = toLink(seen), back = fromLink(link);
      expect(link).toMatch(/^#v=[\w.,=&/-]{1,107}$/);
      expect(back).not.toBeNull();
      if (!back) continue;
      expect(Math.hypot(back.x - seen.x, back.z - seen.z)).toBeLessThan(0.08);
      expect(Math.cos(back.yaw - seen.yaw)).toBeGreaterThan(0.9999);
      expect(Math.abs(back.tilt - seen.tilt)).toBeLessThan(0.006);
      expect([back.building, back.light, toLink(back)]).toEqual([seen.building, seen.light, link]);
    }
  });
  it("is refused when it is broken or strange", () => {
    const bad = ["", "#", "#top", "#v=1,2", "#v=a,b,c,d,e", "#v=NaN,0,100,0,1", "#v=1e999,0,100,0,1", "#v=0,0,-5,0,1", "#v=99999999,0,100,0,1", "#<script>", "#%E0%A4%A", `#${"9".repeat(5000)}`, `#v=0,0,100,0,1&b=<img>`, "#v=0,0,100,0,1&l=noon", "#v=0,0,100,0,1&l=25", "#v=0,0,100,0,1&l=", "#v=0,0,100,0,1&x=9", "#v=0,0,100,0,1&l=day&l=day", "#v=0,0,100,0,1&x=1", "#v=,0,100,0,1", "#v=0,0,100,9,1"];
    for (const hash of bad) expect(fromLink(hash), hash.slice(0, 40)).toBeNull();
  });
});

describe("sharing", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const given = (share: (() => Promise<void>) | null, write: () => Promise<void>): void => { vi.stubGlobal("navigator", { ...(share ? { share } : {}), clipboard: { writeText: write } }); };
  const fine = async (): Promise<void> => undefined, no = (name: string) => async (): Promise<void> => { throw new DOMException("no", name); };
  it("uses the device on a phone, and copies where that is missing or broken", async () => {
    given(fine, no("NotAllowedError"));
    expect(await shareLink("x", true)).toBe("shared");
    given(fine, fine);
    expect(await shareLink("x", false)).toBe("copied");
    given(no("NotAllowedError"), fine);
    expect(await shareLink("x", true)).toBe("copied");
    given(null, no("NotAllowedError"));
    expect(await shareLink("x", true)).toBe("blocked");
  });
  it("does nothing more when somebody changes their mind", async () => {
    const write = vi.fn(fine);
    given(no("AbortError"), write);
    expect(await shareLink("x", true)).toBe("cancelled");
    expect(write).not.toHaveBeenCalled();
  });
});
