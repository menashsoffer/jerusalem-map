import type { Block, Mason, Placing } from "../landmarks/mason";
import { drawShapes } from "./draw";
import { buildEthiopian, ETHIOPIAN_SOLID, ETHIOPIAN_TOP_M } from "./ethiopian";
import type { Shape } from "./shapeList";

// Well known buildings of the city centre. The agents write each as a list of shapes; this file says where they stand.

export type CentreName = "ethiopian";
export interface CentreSite {
  /** The mapped outline that it replaces. */
  id: string;
  placing: Placing;
  /** Metres from the ground at the origin to the highest point. */
  top: number;
  /** Ground that it takes up outside its mapped outline. */
  solid: readonly Block[];
  build(detail: "low" | "high"): Shape[];
}

/** Fitted to the mapped outlines. `y` is the level that the builder called zero. */
export const CENTRE: Readonly<Record<CentreName, CentreSite>> = {
  ethiopian: { id: "6b3b7fa9-54a7-4129-8e11-8db94271c791", placing: { x: 393.6, y: 808, z: -215, along: [1, 0], side: 1 }, top: ETHIOPIAN_TOP_M, solid: ETHIOPIAN_SOLID, build: buildEthiopian },
};
export const CENTRE_NAMES = Object.keys(CENTRE) as CentreName[];

export const drawCentre = (name: CentreName) => (mason: Mason, _: unknown, isFine: boolean): void => drawShapes(mason, CENTRE[name].build(isFine ? "high" : "low"));
