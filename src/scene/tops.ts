import { InstancedMesh, Mesh, Vector3, type Object3D } from "three";

const CELL_M = 4;
const keyOf = (x: number, z: number): number => Math.floor(x / CELL_M) * 100_003 + Math.floor(z / CELL_M);

/** How high everything in these objects reaches above each place: towers and domes, which the heights of the outlines do not know. Takes about a tenth of a second, so it is made once for the landmarks that stand. */
export function findTops(things: readonly Object3D[]): (x: number, z: number) => number | null {
  const tops = new Map<number, number>(), corners = [new Vector3(), new Vector3(), new Vector3()] as const;
  const put = (x: number, y: number, z: number): void => {
    const key = keyOf(x, z), top = tops.get(key);
    if (top === undefined || y > top) tops.set(key, y);
  };
  for (const thing of things) {
    thing.updateWorldMatrix(true, true);
    thing.traverse((one) => {
      if (!(one instanceof Mesh) || one instanceof InstancedMesh) return;
      const position = one.geometry.getAttribute("position"), index = one.geometry.getIndex(), count = index ? index.count : position?.count ?? 0;
      for (let i = 0; i + 2 < count; i += 3) {
        const [a, b, c] = corners;
        corners.forEach((corner, k) => corner.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(one.matrixWorld));
        // Large faces are walked over in steps, or the middle of a flat roof would stay open.
        const steps = Math.min(40, Math.ceil(Math.max(Math.hypot(b.x - a.x, b.z - a.z), Math.hypot(c.x - a.x, c.z - a.z), Math.hypot(c.x - b.x, c.z - b.z)) / (CELL_M * 0.9)) || 1);
        for (let u = 0; u <= steps; u++) for (let v = 0; v <= steps - u; v++) {
          const s = u / steps, t = v / steps, r = 1 - s - t;
          put(a.x * r + b.x * s + c.x * t, a.y * r + b.y * s + c.y * t, a.z * r + b.z * s + c.z * t);
        }
      }
    });
  }
  return (x, z) => tops.get(keyOf(x, z)) ?? null;
}
