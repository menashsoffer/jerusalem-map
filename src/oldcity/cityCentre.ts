import type { Block, Mason, Placing } from "../landmarks/mason";
import { drawShapes } from "./draw";
import { buildEthiopian, ETHIOPIAN_SOLID, ETHIOPIAN_TOP_M } from "./ethiopian";
import { buildNotreDame, NOTRE_DAME_SOLID, NOTRE_DAME_TOP_M } from "./notreDame";
import type { Shape } from "./shapeList";

// Well known buildings of the city centre. The agents write each as a list of shapes; this file says where they stand.

export type CentreName = "ethiopian" | "notreDame";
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
  notreDame: { id: "9181f1c9-7a15-45b1-b57d-71f77925dec1", placing: { x: 801, y: 793.5, z: 305.5, along: [0.8263, -0.5633], side: 1 }, top: NOTRE_DAME_TOP_M, solid: NOTRE_DAME_SOLID, build: buildNotreDame },
};
export const CENTRE_NAMES = Object.keys(CENTRE) as CentreName[];

export const drawCentre = (name: CentreName) => (mason: Mason, _: unknown, isFine: boolean): void => drawShapes(mason, CENTRE[name].build(isFine ? "high" : "low"));
