import { Vector3, type PerspectiveCamera } from "three";
import { groupPins, type Spot } from "../shelters/pinGroups";
import { readShelters, type Shelter, type ShelterFile } from "../shelters/shelters";
import { el } from "../ui/dom";
import { shelterCard, shelterPin, type LayerState } from "../ui/shelterCard";

export interface ShelterLayer {
  readonly state: LayerState;
  /** Off, on, or once more after a failure. The file is downloaded on the first press. */
  toggle(): void;
  /** What the panel shows for the chosen shelter, or null. */
  card(): HTMLElement | null;
  close(): void;
  /** Call after every picture. `within`: on foot, only what is near helps. */
  place(camera: PerspectiveCamera, isShown: boolean, within: number): void;
}

interface Tools {
  load(): Promise<unknown>;
  groundAt(x: number, z: number): number;
  /** The state or the chosen shelter is another one: draw the panel again. */
  onChange(): void;
  /** Brings the eye to one shelter, or nearer to a group so that it comes apart. */
  onPress(place: { x: number; z: number }, isGroup: boolean): void;
  /** Just turned on, and hardly any of them is in the picture. */
  onFew(all: readonly Shelter[]): void;
  refresh(): void;
}

/** A finger needs this much between two pins. */
const APART_PX = 46;
const PIN_ABOVE_M = 3;
/** Fewer than this in the picture would look as if there were no more. */
const FEW = 5;
/** The search box covers what is above this. A pin stands on its point, so it needs its own height too. */
const TOP_PX = 100;

/** Pins of the public shelters. Close ones become one pin with a number, because a pin that just vanished would look like "no shelter here". */
export function createShelterLayer(stage: HTMLElement, tools: Tools): ShelterLayer {
  const layer = el("div", { className: "shelter-pins" }), point = new Vector3(), nodes = new Map<string, HTMLElement>();
  stage.append(layer);
  let state: LayerState = "off", file: ShelterFile | null = null, chosen: Shelter | null = null, isFresh = false;

  const change = (next: LayerState): void => {
    state = next;
    isFresh = next === "on";
    if (next !== "on") chosen = null;
    tools.onChange();
    tools.refresh();
  };
  const press = (members: readonly Shelter[]): void => {
    if (members.length === 1) {
      [chosen] = members;
      tools.onChange();
    }
    const middle = (axis: "x" | "z"): number => members.reduce((sum, shelter) => sum + shelter[axis], 0) / members.length;
    tools.onPress({ x: middle("x"), z: middle("z") }, members.length > 1);
    tools.refresh();
  };
  const pin = (members: readonly Shelter[]): HTMLElement => {
    const count = members.length;
    return el("button", { type: "button", className: "shelter-pin", ariaLabel: count > 1 ? `${count} מקלטים, להתקרב` : `מקלט ${members[0].id}`, onclick: () => press(members) },
      shelterPin(), count > 1 ? el("b", {}, String(count)) : null);
  };

  return {
    get state() { return state; },
    toggle: () => {
      if (state === "on" || state === "loading") return change("off");
      if (file) return change("on");
      change("loading");
      tools.load().then((json) => { file = readShelters(json); if (state === "loading") change("on"); }).catch((error: unknown) => {
        console.error(error);
        if (state === "loading") change("failed");
      });
    },
    card: () => (chosen && file ? shelterCard(chosen, file, () => { chosen = null; tools.onChange(); tools.refresh(); }) : null),
    close: () => { chosen = null; },
    place: (camera, isShown, within) => {
      const all = state === "on" && isShown && file ? file.shelters : [], width = stage.clientWidth, height = stage.clientHeight;
      const spots = all.map(({ x, z }): Spot | null => {
        point.set(x, tools.groundAt(x, z) + PIN_ABOVE_M, z);
        if (camera.position.distanceTo(point) > within) return null;
        point.project(camera);
        const spot = { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
        return point.z < 1 && spot.x > 0 && spot.x < width && spot.y > TOP_PX && spot.y < height ? spot : null;
      });
      if (isFresh && all.length > 0) {
        isFresh = false;
        if (spots.filter((spot) => spot !== null).length < FEW) tools.onFew(all);
      }
      const old = new Set(nodes.keys());
      for (const { x, y, members } of groupPins(spots, APART_PX)) {
        const own = members.map((i) => all[i]), key = own.map(({ id }) => id).sort().join();
        let node = nodes.get(key);
        if (!node) {
          node = pin(own);
          nodes.set(key, node);
          layer.append(node);
        }
        old.delete(key);
        node.setAttribute("aria-pressed", String(chosen !== null && own.includes(chosen)));
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -100%)`;
      }
      for (const key of old) { nodes.get(key)?.remove(); nodes.delete(key); }
    },
  };
}
