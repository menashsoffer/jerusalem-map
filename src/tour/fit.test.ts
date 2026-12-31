import { PerspectiveCamera, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { fitDistance, type Look } from "./fit";

const SCREENS = [[390, 844, 0.55], [390, 664, 0.5], [360, 640, 0.5]] as const;
const LOOKS: readonly Look[] = [[245, 0], [330, 120], [90, 60]].map(([length, width]) => ({ x: 0, z: 0, axis: { x: 0, z: 1 }, length, width }));

describe("fitDistance", () => {
  // The same camera as in view.ts: the picture is moved up by 0.19 of its height.
  it.each(SCREENS)("keeps every corner above the card on a phone of %i by %i", (width, height, share) => {
    for (const look of LOOKS) {
      const away = fitDistance(look, { width, height, cardTop: height * share });
      const camera = new PerspectiveCamera(42, width / height, 1, 9000);
      camera.setViewOffset(width, height, 0, height * 0.19, width, height);
      camera.position.set(0, away * 0.6, away * 0.8);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      for (const x of [-look.width, look.width]) for (const z of [-look.length, look.length]) {
        const point = new Vector3(x, 0, z).project(camera), px = ((point.x + 1) / 2) * width, py = ((1 - point.y) / 2) * height;
        expect(py).toBeLessThan(height * share - 20);
        expect(py).toBeGreaterThan(90);
        expect(Math.abs(px - width / 2)).toBeLessThan(width / 2 - 40);
      }
    }
  });
  it.each([[1366, 800], [1280, 900], [1180, 820], [1024, 700], [834, 1112]])("keeps every corner beside the panel in a window of %i by %i", (width, height) => {
    for (const look of LOOKS) for (const turn of width < height ? [0] : [0, 0.7, 1.57, 2.4]) {
      const away = fitDistance(look, { width, height, cardTop: 0 });
      const camera = new PerspectiveCamera(42, width / height, 1, 9000);
      camera.setViewOffset(width, height, 193, 0, width, height);
      camera.position.set(Math.sin(turn) * away * 0.8, away * 0.6, Math.cos(turn) * away * 0.8);
      camera.lookAt(0, 0, 0);
      camera.updateMatrixWorld();
      for (const x of [-look.width, look.width]) for (const z of [-look.length, look.length]) {
        const point = new Vector3(x, 0, z).project(camera), px = ((point.x + 1) / 2) * width, py = ((1 - point.y) / 2) * height;
        expect(px).toBeGreaterThan(20);
        expect(px).toBeLessThan(width - 386 - 20);
        expect(py).toBeGreaterThan(60);
        expect(py).toBeLessThan(height - 20);
      }
    }
  });
});
