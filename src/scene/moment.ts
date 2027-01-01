import { sunAt } from "../data/sun";

export type Hour = "day" | "sunset" | "night";
/** What somebody can choose. "now" follows the real sun over Jerusalem. */
export type HourChoice = "now" | Hour;

export interface Moment {
  /** How much of each light of the map, together 1. */
  mix: Readonly<Record<Hour, number>>;
  /** Where the light comes from, in degrees: clockwise from north, and above the horizon. */
  from: readonly [azimuth: number, height: number];
  /** Strength of the direct light beside the one of the mix. 0 between the last sun and the first moonlight. */
  direct: number;
  /** Hour in Jerusalem, 0 to 24. Decides how many windows are lit. */
  clock: number;
}

const MOON = [150, 52] as const;
const FIXED: Readonly<Record<Hour, Moment>> = {
  day: { mix: { day: 1, sunset: 0, night: 0 }, from: [218, 44], direct: 1, clock: 13 },
  sunset: { mix: { day: 0, sunset: 1, night: 0 }, from: [262, 11], direct: 1, clock: 18 },
  // The hour at which most windows are lit.
  night: { mix: { day: 0, sunset: 0, night: 1 }, from: MOON, direct: 1, clock: 20 },
};
/** A lower sun would only draw shadows longer than the map. */
const LOWEST_SUN = 4;
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const ramp = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

export function momentOf(choice: HourChoice, now: number): Moment {
  if (choice !== "now") return FIXED[choice];
  const { azimuth, height, day, sunset, night } = sunAt(now), [hours, minutes] = clock.format(now).split(":").map(Number);
  // The sun fades out while it sets. Only then does the moonlight come, from its own side, so that no shadow jumps.
  const isSun = height > -1;
  return {
    mix: { day, sunset, night }, clock: hours + minutes / 60,
    from: isSun ? [azimuth, Math.max(height, LOWEST_SUN)] : MOON,
    direct: isSun ? ramp(-1, 5, height) : ramp(-8, -14, height),
  };
}
