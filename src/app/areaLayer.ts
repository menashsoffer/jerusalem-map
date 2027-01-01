import { areaAt, readAreas, type Area, type AreaLayer, type AreaSet } from "../areas/areas";
import { areaCard } from "../ui/areaCard";
import type { LayerState } from "../ui/shelterCard";

export interface Areas {
  /** The one that was pressed last, or null. */
  readonly layer: AreaLayer | null;
  readonly state: LayerState;
  /** What to paint. Null while nothing is on. */
  readonly set: AreaSet | null;
  readonly chosen: Area | null;
  /** On, off, the other one instead, or once more after a failure. Its files are downloaded on the first press. */
  press(layer: AreaLayer): void;
  off(): void;
  /** Chooses the area at this spot. False when there is none. */
  choose(x: number, z: number): boolean;
  card(): HTMLElement | null;
  close(): void;
}

interface Tools {
  /** The files of one layer, one for each part of the map. */
  load(layer: AreaLayer): Promise<readonly unknown[]>;
  onState(): void;
  onChoice(): void;
}

/** Real numbers by area, one layer at a time. */
export function createAreaLayer({ load, onState, onChoice }: Tools): Areas {
  const sets = new Map<AreaLayer, AreaSet>(), loading = new Map<AreaLayer, Promise<void>>();
  let layer: AreaLayer | null = null, state: LayerState = "off", chosen: Area | null = null;
  const change = (next: LayerState): void => {
    state = next;
    if (next === "off") layer = null;
    chosen = null;
    onState();
  };
  const fetchOnce = (wanted: AreaLayer): Promise<void> => {
    const now = loading.get(wanted) ?? load(wanted).then((files) => { sets.set(wanted, readAreas(wanted, files)); }).catch((error: unknown) => { console.error(error); }).then(() => { loading.delete(wanted); });
    loading.set(wanted, now);
    return now;
  };
  const areas: Areas = {
    get layer() { return layer; },
    get state() { return state; },
    get set() { return layer !== null && state === "on" ? sets.get(layer) ?? null : null; },
    get chosen() { return chosen; },
    press: (wanted) => {
      if (layer === wanted && state !== "failed") return change("off");
      layer = wanted;
      if (sets.has(wanted)) return change("on");
      change("loading");
      // Only what is still wanted by then is shown.
      void fetchOnce(wanted).then(() => { if (layer === wanted && state === "loading") change(sets.has(wanted) ? "on" : "failed"); });
    },
    off: () => { if (layer !== null) change("off"); },
    choose: (x, z) => {
      const hit = areas.set && areaAt(areas.set, x, z);
      if (!hit) return false;
      chosen = hit;
      onChoice();
      return true;
    },
    card: () => (chosen && areas.set ? areaCard(chosen, areas.set, () => { chosen = null; onChoice(); }) : null),
    close: () => { chosen = null; },
  };
  return areas;
}
