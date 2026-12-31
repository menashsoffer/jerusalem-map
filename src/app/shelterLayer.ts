import { Vector3, type PerspectiveCamera } from "three";
import { groupPins, type Spot } from "../shelters/pinGroups";
import { readShelters, type Shelter, type ShelterFile } from "../shelters/shelters";
import { el } from "../ui/dom";
import { shelterCard, shelterPin, type LayerState } from "../ui/shelterCard";

export interface ShelterLayer {
  readonly state: LayerState;
  /** Null before the download. */
  readonly file: ShelterFile | null;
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
  /** Another state: draw the switch again. */
  onState(): void;
  /** A shelter was chosen or closed: draw the panel again. */
  onChoice(): void;
  /** Brings the eye to one shelter, or to all of a group, near enough that they come apart. */
  onPress(members: readonly Shelter[]): void;
  /** On foot the eye does not jump, so a group opens its nearest shelter. */
  isWalking(): boolean;
  /** Just turned on, and hardly any of them is in the picture. */
  onFew(all: readonly Shelter[]): void;
  refresh(): void;
}

/** A finger needs this much between two pins. */
const APART_PX = 46;
const PIN_ABOVE_M = 3;
/** Fewer than this in the picture would look as if there were no more. */
const FEW = 5;
/** A pin stands on its point, so it needs its own height above it. On a phone the search box covers the whole width. */
const TOP_PX = 48, TOP_PHONE_PX = 90, PHONE_WIDTH_PX = 820;

/** The most shelters that fit in one box, for a screen that cannot show all of them at once. */
export function densest(all: readonly Shelter[], half: { x: number; z: number }): readonly Shelter[] {
  let best: readonly Shelter[] = all.slice(0, 1);
  for (const { x } of all) for (const { z } of all) {
    // A box with one shelter on its west side and one on its north side.
    const inside = all.filter((one) => one.x >= x && one.x <= x + half.x * 2 && one.z >= z && one.z <= z + half.z * 2);
    if (inside.length > best.length) best = inside;
  }
  return best;
}

/** Pins of the public shelters. Close ones become one pin with a number, because a pin that just vanished would look like "no shelter here". */
export function createShelterLayer(stage: HTMLElement, tools: Tools): ShelterLayer {
  const layer = el("div", { className: "shelter-pins" }), point = new Vector3(), nodes = new Map<string, HTMLElement>();
  stage.append(layer);
  let state: LayerState = "off", file: ShelterFile | null = null, chosen: Shelter | null = null, isFresh = false, loading: Promise<void> | null = null;
  const eye = new Vector3();

  const change = (next: LayerState): void => {
    state = next;
    isFresh = next === "on";
    if (next !== "on") chosen = null;
    tools.onState();
    tools.refresh();
  };
  const press = (members: readonly Shelter[]): void => {
    if (members.length === 1 || tools.isWalking()) {
      const away = ({ x, z }: Shelter): number => Math.hypot(x - eye.x, z - eye.z);
      chosen = members.reduce((best, one) => (away(one) < away(best) ? one : best));
      tools.onChoice();
    }
    tools.onPress(members);
    tools.refresh();
  };
  const pin = (members: readonly Shelter[]): HTMLElement => {
    const count = members.length;
    return el("button", { type: "button", className: "shelter-pin", ariaLabel: count > 1 ? `${count} מקלטים` : `מקלט ${members[0].id}`, onclick: () => press(members) },
      shelterPin(), count > 1 ? el("b", {}, String(count)) : null);
  };

  return {
    get state() { return state; },
    get file() { return file; },
    toggle: () => {
      if (state === "on" || state === "loading") return change("off");
      if (file) return change("on");
      change("loading");
      // Off and on again while it comes: still the same download.
      loading ??= tools.load().then((json) => { file = readShelters(json); }).catch((error: unknown) => { console.error(error); }).then(() => {
        loading = null;
        if (state === "loading") change(file ? "on" : "failed");
      });
    },
    card: () => (chosen && file ? shelterCard(chosen, file, () => { chosen = null; tools.onChoice(); tools.refresh(); }) : null),
    close: () => { chosen = null; },
    place: (camera, isShown, within) => {
      const all = state === "on" && isShown && file ? file.shelters : [], width = stage.clientWidth, height = stage.clientHeight, top = width <= PHONE_WIDTH_PX ? TOP_PHONE_PX : TOP_PX;
      eye.copy(camera.position);
      const spots = all.map(({ x, z }): Spot | null => {
        point.set(x, tools.groundAt(x, z) + PIN_ABOVE_M, z);
        if (camera.position.distanceTo(point) > within) return null;
        point.project(camera);
        const spot = { x: ((point.x + 1) / 2) * width, y: ((1 - point.y) / 2) * height };
        return point.z < 1 && spot.x > 0 && spot.x < width && spot.y > top && spot.y < height ? spot : null;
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
      for (const key of old) {
        const gone = nodes.get(key), hadFocus = gone !== undefined && gone === document.activeElement;
        gone?.remove();
        nodes.delete(key);
        // Whoever uses a keyboard goes on from the pin that took in the first of these shelters.
        if (hadFocus) [...nodes].find(([other]) => other.split(",").includes(key.split(",")[0]))?.[1].focus({ preventScroll: true });
      }
    },
  };
}
