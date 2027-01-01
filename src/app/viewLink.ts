// An address that opens the map at one place. Written by Muse for this map.
import type { HourChoice } from "../scene/moment";

export interface Seen {
  /** What is looked at, or where somebody stands. Metres, x east, z south. */
  x: number; z: number;
  /** Metres from the eye to it. Up to `ON_FOOT_M` somebody stands in the street. */
  distance: number;
  /** Where the eye looks, clockwise from north, and how steeply it looks down, below 0 up. In radians. */
  yaw: number; tilt: number;
  building?: string; light?: HourChoice;
}
export const ON_FOOT_M = 2;

const LIGHTS: readonly HourChoice[] = ["now", "day", "sunset", "night"];
const BUILDING_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(\/\d{1,2})?$/i;
const FARTHEST_M = 20_000, LONGEST = 110, STEEPEST = 1.6;
const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));
/** In whole decimetres, because a walker stands close to walls. */
const place = (value: number): string => String(Number(clamp(value, -FARTHEST_M, FARTHEST_M).toFixed(1)) + 0);
/** "1.20" becomes "1.2", and "-0" becomes "0". */
const angle = (value: number): string => String(Number(value.toFixed(2)) + 0);

/** Only the place and the view go in: no name, nothing about a building but its number, and nothing about who sends it. */
export function toLink({ x, z, distance, yaw, tilt, building, light }: Seen): string {
  const view = [place(x), place(z), Math.round(clamp(distance, 1, 10_000)), angle(Math.atan2(Math.sin(yaw), Math.cos(yaw))), angle(clamp(tilt, -STEEPEST, STEEPEST))].join(",");
  return `#v=${view}${building !== undefined && BUILDING_ID.test(building) ? `&b=${building}` : ""}${light ? `&l=${light}` : ""}`;
}

/** Null for anything that is not a good link. */
export function fromLink(hash: string): Seen | null {
  if (hash.length > LONGEST || !/^#v=[\w.,=&/-]+$/.test(hash)) return null;
  const [view, ...more] = hash.slice(3).split("&"), fields = view.split(",");
  if (fields.length !== 5 || fields.some((field) => !/^-?\d{1,6}(\.\d{1,4})?$/.test(field))) return null;
  const [x, z, distance, yaw, tilt] = fields.map(Number);
  if (Math.abs(x) > FARTHEST_M || Math.abs(z) > FARTHEST_M || distance <= 0 || distance > 10_000 || Math.abs(yaw) > 3.15 || Math.abs(tilt) > STEEPEST) return null;
  const seen: Seen = { x, z, distance, yaw, tilt };
  for (const part of more) {
    const [key, value = "", ...rest] = part.split("="), light = LIGHTS.find((one) => one === value);
    if (rest.length > 0) return null;
    if (key === "b" && seen.building === undefined && BUILDING_ID.test(value)) seen.building = value;
    else if (key === "l" && seen.light === undefined && light) seen.light = light;
    else return null;
  }
  return seen;
}

export type Shared = "shared" | "copied" | "cancelled" | "blocked";
/** Through the device itself on a phone, and by copying elsewhere. Call it right in the press, or the browser refuses. */
export async function shareLink(url: string, isPhone: boolean): Promise<Shared> {
  if (isPhone && "share" in navigator) {
    try {
      await navigator.share({ url });
      return "shared";
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return "copied";
  } catch { return "blocked"; }
}
