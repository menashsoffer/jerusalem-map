import type { City } from "../data/cityData";

/** Where an invented bus stands to serve a mapped stop. */
export interface BusHalt { stop: number; road: number; isReversed: boolean; /** Metres from where the direction enters the road to the middle of the bus. */ at: number; /** Metres right of the middle of the road. */ side: number }

/** A stop belongs to the road whose right-hand kerb is this near. */
const KERB_REACH_M = 6.5;
const KERB_INSIDE_M = 1.5;
/** The front door halts a little past the shelter. */
const PAST_M = 1.5;
/** Room for the bus on a short road, so that it does not stand on a junction. */
const END_M = 9;
const HALF_BUS_M = 1.6;

/** A bus that has to stand farther than this from its stop, because of a junction, does not serve it. */
const OFF_MAX_M = 5;
/** The stop has to lie this far beside the bus, or its doors open into the shelter. */
const BESIDE_MIN_M = 1.3;

/** Pairs each mapped bus stop with the side of the road that it serves. Stops that no road passes on the right are left out. */
export function busHalts({ roads, street }: Pick<City, "roads" | "street">): BusHalt[] {
  const halts: BusHalt[] = [];
  (street.stops ?? []).forEach(({ x, z }, stop) => {
    let best: BusHalt | null = null, least = Infinity;
    roads.forEach(({ line, width, oneWay, roadClass }, road) => {
      if (width < 6 || roadClass === "service" || roadClass === "living_street") return;
      let length = 0, near = Infinity, at = 0, beside = 0;
      for (let i = 0; i + 3 < line.length; i += 2) {
        const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], long = Math.hypot(dx, dz) || 1;
        const on = Math.min(long, Math.max(0, ((x - line[i]) * dx + (z - line[i + 1]) * dz) / long)), px = x - line[i] - (dx * on) / long, pz = z - line[i + 1] - (dz * on) / long, far = Math.hypot(px, pz);
        if (far < near) [near, at, beside] = [far, length + on, (pz * dx - px * dz) / long];
        length += long;
      }
      const isReversed = beside < 0, toKerb = near - width / 2;
      if ((oneWay && isReversed) || toKerb > KERB_REACH_M || toKerb < -KERB_INSIDE_M || toKerb >= least || length < END_M * 2) return;
      const wanted = (isReversed ? length - at : at) + PAST_M, own = Math.min(length - END_M, Math.max(END_M, wanted)), side = width / 2 - HALF_BUS_M;
      if (Math.abs(own - wanted) > OFF_MAX_M || near - side < BESIDE_MIN_M) return;
      least = toKerb;
      best = { stop, road, isReversed, at: own, side };
    });
    if (best) halts.push(best);
  });
  return halts.sort((a, b) => a.at - b.at);
}
