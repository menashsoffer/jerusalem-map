import { buildItalianBlocks } from "./italianBlocks";
import { buildItalianChapel, ITALIAN_TOP_M } from "./italianChapel";
import type { Block } from "../landmarks/mason";
import type { Shape } from "./shapeList";

// The Italian Hospital on Shivtei Israel Street, in two parts that share one set of axes: the blocks are Instinct's, the chapel and the tower are Muse's.
export { ITALIAN_TOP_M };
/** The tower stands in the courtyard, outside the mapped outline. */
export const ITALIAN_SOLID: readonly Block[] = [[16.9, 21.7, 54.8, 59.6]];
export const buildItalianHospital = (detail: "low" | "high"): Shape[] => [...buildItalianBlocks(detail), ...buildItalianChapel(detail)];
