import { BoxGeometry, Matrix4, MeshBasicMaterial, PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { createInView } from "./inView";
import { Model } from "./parts";
import { createScatter } from "./scatter";

const camera = new PerspectiveCamera(42, 1.8, 0.3, 9000), seen = createInView();
function lookFrom(eye: readonly [number, number, number], at: readonly [number, number, number]): Vector3 {
  camera.position.set(...eye);
  camera.lookAt(...at);
  camera.updateMatrixWorld();
  seen.set(new Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).elements, camera.position, 450 * camera.projectionMatrix.elements[5]);
  return camera.getWorldDirection(new Vector3());
}
let seed = 11;
const random = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;

describe("what is drawn of the small things", () => {
  const places = Array.from({ length: 4000 }, () => ({ x: random() * 1200 - 600, y: random() * 30, z: random() * 1200 - 600, turn: random() * 6, colour: "#ff0000" }));
  const scatter = createScatter(places, [{ geometry: new BoxGeometry(2, 2, 2), material: new MeshBasicMaterial(), reachM: 200 }, { geometry: new BoxGeometry(2, 2, 2), material: new MeshBasicMaterial(), reachM: 500 }]);
  const drawn = (): Set<string> => new Set(scatter.meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, i) => `${mesh.instanceMatrix.array[i * 16 + 12].toFixed(2)}/${mesh.instanceMatrix.array[i * 16 + 14].toFixed(2)}`)));
  const nameOf = ({ x, z }: { x: number; z: number }): string => `${Math.fround(x).toFixed(2)}/${Math.fround(z).toFixed(2)}`;

  it("leaves nothing out that is in the picture, and much that is not", () => {
    for (const [eye, at] of [[[0, 12, 0], [100, 8, 40]], [[-300, 5, 200], [-310, 20, -100]], [[100, 260, 300], [60, 0, 0]]] as const) {
      const looking = lookFrom(eye, at);
      scatter.update(camera.position, looking, 1, null);
      const all = drawn();
      scatter.update(camera.position, looking, 1, seen);
      const chosen = drawn();
      for (const place of places) {
        const spot = new Vector3(place.x, place.y, place.z).project(camera), isInPicture = Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1 && spot.z < 1;
        if (isInPicture && all.has(nameOf(place))) expect(chosen.has(nameOf(place))).toBe(true);
      }
      for (const name of chosen) expect(all.has(name)).toBe(true);
      expect(chosen.size).toBeGreaterThan(20);
      expect(chosen.size).toBeLessThan(all.size * 0.75);
    }
  });
});

describe("a model", () => {
  it("shares the corners of its triangles and keeps its shape", () => {
    const look = { colour: "#808080" }, geometry = new Model().box(0, 0, 0, 2, 1, 1, look).pole(3, 0, 0, 2, 0.1, 0.1, look, 8).build();
    expect(geometry.index?.count).toBe(36 + 8 * 12);
    expect(geometry.getAttribute("position").count).toBeLessThan(36 + 8 * 6);
    expect(geometry.boundingSphere?.radius).toBeGreaterThan(1.5);
  });
});
