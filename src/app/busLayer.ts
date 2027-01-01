import { Vector3, type Raycaster } from "three";
import type { LiveBuses } from "../live/liveBuses";
import type { ShownBus } from "../live/busTracks";
import { busCard, busInfo, statusText, type BusMoment, type LiveCard } from "../ui/busCard";
import { el } from "../ui/dom";
import type { Label, Labels } from "./labels";
import type { View } from "./view";

export interface BusLayer {
  setOn(isOn: boolean): void;
  /** Says whether the buses are live. */
  status: HTMLElement;
  /** What the panel shows for the chosen bus, or null. */
  card(): HTMLElement | null;
  /** Opens the bus under the finger. `reach`: how far away a bus can be and still be the thing that was tapped. */
  tap(raycaster: Raycaster, reach: () => number): boolean;
  close(): void;
  /** Call after every picture. */
  follow(isWalking: boolean): void;
}

interface Tools {
  labels: Labels;
  groundAt(x: number, z: number): number;
  isPhone: boolean;
  /** Something else is chosen, or nothing: draw the panel again. */
  onChange(): void;
  /** Brings the eye to a bus whose number was pressed. */
  onPress(bus: ShownBus): void;
  view: Pick<View, "ride" | "endRide" | "isRiding" | "isWalking">;
  refresh(): void;
  wait(): number;
}

const NUMBER_ABOVE_M = 5.2;
const ON_FOOT_M = 260;
/** From high above traffic stands still, but the real buses go on at this pace. */
const TICK_MS = 500;

/** Puts the real buses on the screen: their numbers, the card of a chosen one, and the line that says how fresh they are. */
export function createBusLayer(live: LiveBuses, tools: Tools): BusLayer {
  const { labels, isPhone, view } = tools;
  let chosen: string | "info" | null = null, card: LiveCard | null = null, cardLine = "", signature = "", places: { bus: string; label: Label }[] = [];
  const statusLine = new Text(), status = el("button", { type: "button", id: "bus-status", onclick: () => open(chosen === "info" ? null : "info") }, el("i"), el("span", { role: "status" }, statusLine));

  const moment = (): BusMoment => ({ state: live.state, count: live.shown.length, shownTime: live.shownTime, newest: live.newest, now: Date.now() });
  const find = (bus: string | null): ShownBus | null => live.shown.find((other) => other.bus === bus) ?? null;
  const open = (next: typeof chosen): void => {
    if (next !== chosen) view.endRide();
    chosen = next;
    card = null;
    tools.onChange();
    tools.refresh();
  };
  const press = (bus: string): void => {
    const own = find(bus);
    open(bus);
    if (own) tools.onPress(own);
  };
  const ride = {
    isRiding: view.isRiding,
    isPossible: () => !view.isWalking(),
    press: () => {
      const bus = chosen;
      if (view.isRiding()) view.endRide(); else view.ride(() => find(bus), tick);
      tick();
    },
  };
  const nameKey = (lineRef: number): string => { const name = live.nameOf(lineRef); return name ? `${name.short}/${name.to}` : ""; };

  const tick = (): void => {
    const now = moment(), text = statusText(now);
    if (statusLine.data !== text) statusLine.data = text;
    status.dataset.state = now.state;
    if (!card || chosen === null) return;
    const bus = find(chosen);
    // The name of a line can arrive after its first bus.
    if (bus && cardLine !== nameKey(bus.lineRef)) { card = null; tools.onChange(); } else card.update(now, bus);
  };
  const setOn = (isOn: boolean): void => {
    live.setOn(isOn);
    status.hidden = !isOn;
    if (!isOn && chosen !== null) open(null);
    if (isOn && live.state !== "live") askedAt = -Infinity;
    if (isOn) ask();
    tick();
    tools.refresh();
  };

  let timer = 0, askedAt = -Infinity, isAsking = false;
  const ask = (): void => {
    clearTimeout(timer);
    if (!live.isOn || document.hidden || isAsking) return;
    const left = askedAt + tools.wait() - Date.now();
    if (left > 0) { timer = window.setTimeout(ask, left); return; }
    isAsking = true;
    askedAt = Date.now();
    live.refresh().finally(() => { isAsking = false; tick(); tools.refresh(); ask(); });
  };
  document.addEventListener("visibilitychange", ask);
  addEventListener("online", () => { if (live.state !== "live") askedAt = -Infinity; ask(); });
  setInterval(() => {
    if (document.hidden || !live.isOn) return;
    tick();
    if (live.needsFrame()) tools.refresh();
  }, TICK_MS);
  setOn(false);

  return {
    status, setOn,
    close: () => { chosen = null; card = null; view.endRide(); },
    card: () => {
      if (chosen === null) return null;
      const bus = find(chosen);
      if (!card) {
        card = chosen === "info" ? busInfo(() => open(null)) : busCard(bus && live.nameOf(bus.lineRef), () => open(null), ride);
        cardLine = bus ? nameKey(bus.lineRef) : "";
      }
      card.update(moment(), bus);
      return card.node;
    },
    tap: ({ ray }, reach) => {
      const point = new Vector3();
      let best: ShownBus | null = null, nearest = Infinity;
      for (const bus of live.shown) {
        point.set(bus.x, tools.groundAt(bus.x, bus.z) + 1.6, bus.z);
        const along = point.clone().sub(ray.origin).dot(ray.direction);
        if (along > 0 && along < nearest && ray.distanceToPoint(point) < Math.max(3.4, along * 0.012)) [best, nearest] = [bus, along];
      }
      if (!best || nearest > reach()) return false;
      open(best.bus);
      return true;
    },
    follow: (isWalking) => {
      const { shown } = live, next = `${isWalking}|${chosen}|${shown.map(({ bus, lineRef }) => `${bus}:${live.nameOf(lineRef)?.short ?? ""}`).join()}`;
      if (next !== signature) {
        signature = next;
        places = shown.flatMap(({ bus, lineRef }) => {
          const name = live.nameOf(lineRef);
          return name?.short ? [{ bus, label: { text: name.short, x: 0, y: 0, z: 0, kind: "bus" as const, reach: isWalking ? ON_FOOT_M : Infinity, isChosen: bus === chosen, onPress: () => press(bus) } }] : [];
        });
        // The chosen one comes first, so that its number is never the one that is left out.
        places.sort((a, b) => Number(b.bus === chosen) - Number(a.bus === chosen));
        labels.setMoving(places.map(({ label }) => label), isPhone ? 14 : 40);
      }
      for (const { bus, label } of places) {
        const own = find(bus);
        if (own) [label.x, label.y, label.z] = [own.x, tools.groundAt(own.x, own.z) + NUMBER_ABOVE_M, own.z];
      }
    },
  };
}
