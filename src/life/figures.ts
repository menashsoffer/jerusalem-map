import { PEOPLE, type PersonKind } from "../scene/people";
import type { Figure } from "../scene/models";

/** So many of all people look like Muse's ten figures. The others wear plain trousers or a dress. */
const VARIED = 0.6;
const PLAIN = (1 - VARIED) / 2;
const SHARES: readonly (readonly [Figure, number])[] = [
  ["trousers", PLAIN], ["dress", PLAIN], ...(Object.keys(PEOPLE) as PersonKind[]).map((kind) => [kind, PEOPLE[kind].share * VARIED] as const),
];

/** Who a person is, from their `style` (0 to 999). Always the same for the same style. */
export function figureOf(style: number): Figure {
  // Spread out, because the same number also gives the height.
  let left = ((style * 7919) % 1000) / 1000;
  for (const [figure, share] of SHARES) {
    if (left < share) return figure;
    left -= share;
  }
  return "trousers";
}

/** Cats do not wait for the bus, and a pram is too long for the way through its door. */
export const canRide = (style: number): boolean => { const figure = figureOf(style); return figure !== "cat" && figure !== "stroller"; };
