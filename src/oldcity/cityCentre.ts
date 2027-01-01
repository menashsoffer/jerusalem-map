import type { Block, Mason, Placing } from "../landmarks/mason";
import { buildCityHall, CITY_HALL_TOP_M } from "./cityHall";
import { drawShapes } from "./draw";
import { buildEthiopian, ETHIOPIAN_SOLID, ETHIOPIAN_TOP_M } from "./ethiopian";
import { buildGenerali, GENERALI_TOP_M } from "./generali";
import { buildItalianHospital, ITALIAN_SOLID, ITALIAN_TOP_M } from "./italianHospital";
import { buildNotreDame, NOTRE_DAME_SOLID, NOTRE_DAME_TOP_M } from "./notreDame";
import { withUndersides, type Shape } from "./shapeList";

// Well known buildings of the city centre. The agents write each as a list of shapes; this file says where they stand.

export type CentreName = "ethiopian" | "generali" | "italianHospital" | "notreDame" | "cityHall";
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
  ethiopian: { id: "6b3b7fa9-54a7-4129-8e11-8db94271c791", placing: { x: 393.6, y: 808, z: -215, along: [1, 0], side: 1 }, top: ETHIOPIAN_TOP_M, solid: ETHIOPIAN_SOLID, build: (detail) => withUndersides(buildEthiopian(detail), 2) },
  generali: { id: "529b8db7-0fe9-438e-9a52-1621b8825cd1", placing: { x: 431.8, y: 799.1, z: 261.1, along: [0.6046, 0.7965], side: 1 }, top: GENERALI_TOP_M, solid: [], build: buildGenerali },
  italianHospital: { id: "c3952918-afe4-4593-80bb-982fd7f1e0fb", placing: { x: 687.5, y: 790.2, z: -215.4, along: [1, 0], side: 1 }, top: ITALIAN_TOP_M, solid: ITALIAN_SOLID, build: buildItalianHospital },
  notreDame: { id: "9181f1c9-7a15-45b1-b57d-71f77925dec1", placing: { x: 801, y: 793.5, z: 305.5, along: [0.8263, -0.5633], side: 1 }, top: NOTRE_DAME_TOP_M, solid: NOTRE_DAME_SOLID, build: (detail) => withUndersides(buildNotreDame(detail), 2) },
  cityHall: { id: "313d12ad-f508-4452-86d2-de7e85d7e0d5", placing: { x: 614.2, y: 800.7, z: 244.7, along: [0.8868, -0.4621], side: 1 }, top: CITY_HALL_TOP_M, solid: [], build: (detail) => withUndersides(buildCityHall(detail), 2) },
};
export const CENTRE_NAMES = Object.keys(CENTRE) as CentreName[];

export const drawCentre = (name: CentreName) => (mason: Mason, _: unknown, isFine: boolean): void => drawShapes(mason, CENTRE[name].build(isFine ? "high" : "low"));
