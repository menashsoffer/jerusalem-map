import { sunAt, sunTimes } from "../data/sun";

export type Hour = "day" | "sunset" | "night";
/** What somebody can choose. "now" follows the real sun over Jerusalem, and a number is that hour of today there. The three names are painted by hand; only older links and choices use them. */
export type HourChoice = "now" | Hour | number;

export interface Moment {
  /** How much of each light of the map, together 1. */
  mix: Readonly<Record<Hour, number>>;
  /** Where the light comes from, in degrees: clockwise from north, and above the horizon. */
  from: readonly [azimuth: number, height: number];
  /** Strength of the direct light beside the one of the mix. 0 between the last sun and the first moonlight. */
  direct: number;
  /** The sun or the moon as the sky shows it, and how clearly, 0 to 1. The sun sinks below the horizon here, while the light above never comes from below. */
  disc: { from: readonly [azimuth: number, height: number]; share: number };
  /** Hour in Jerusalem, 0 to 24. Decides how many windows are lit. */
  clock: number;
}

const MOON = [150, 52] as const;
const FIXED: Readonly<Record<Hour, Moment>> = {
  day: { mix: { day: 1, sunset: 0, night: 0 }, from: [218, 44], direct: 1, disc: { from: [218, 44], share: 1 }, clock: 13 },
  sunset: { mix: { day: 0, sunset: 1, night: 0 }, from: [262, 11], direct: 1, disc: { from: [262, 11], share: 1 }, clock: 18 },
  // The hour at which most windows are lit.
  night: { mix: { day: 0, sunset: 0, night: 1 }, from: MOON, direct: 1, disc: { from: MOON, share: 1 }, clock: 20 },
};
/** A lower sun would only draw shadows longer than the map. */
const LOWEST_SUN = 4;
/** The sun this far below the horizon leaves no glow in the sky. From here on the moon may show. */
const DUSK = -8;
const clock = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
/** Hour of a moment in Jerusalem, 0 to 24, in whole minutes. */
const hourOf = (ms: number): number => {
  const [hours, minutes] = clock.format(ms).split(":").map(Number);
  return hours + minutes / 60;
};
/** In hours of the day in Jerusalem. */
export interface SunHours { clock: number; rise: number; set: number }
export const sunHours = (now: number): SunHours => {
  const { rise, set } = sunTimes(now);
  return { clock: hourOf(now), rise: hourOf(rise), set: hourOf(set) };
};
/** Where a choice stands on a bar of the whole day. */
export const shownHour = (choice: HourChoice, sun: SunHours): number =>
  (typeof choice === "number" ? choice : choice === "now" ? sun.clock : choice === "sunset" ? sun.set : FIXED[choice].clock);
/** From a link or from what a browser kept. Null for anything else. */
export function readChoice(text: string): HourChoice | null {
  if (text === "now" || text === "day" || text === "sunset" || text === "night") return text;
  return /^\d{1,2}(\.(25|5|75))?$/.test(text) && Number(text) <= 24 ? Number(text) : null;
}
/** That hour of today in Jerusalem. On the two days a year when the clocks change there, the hours between are one more or one fewer. */
function todayAt(hour: number, now: number): number {
  const guess = now + (hour - hourOf(now)) * 3_600_000, off = ((hour - hourOf(guess) + 36) % 24) - 12;
  return guess + off * 3_600_000;
}
const ramp = (from: number, to: number, value: number): number => Math.min(1, Math.max(0, (value - from) / (to - from)));

export function momentOf(choice: HourChoice, now: number): Moment {
  if (typeof choice === "number") return momentOf("now", todayAt(choice, now));
  if (choice !== "now") return FIXED[choice];
  const { azimuth, height, day, sunset, night } = sunAt(now);
  // The sun fades out while it sets. Only then does the moonlight come, from its own side, so that no shadow jumps.
  const isSun = height > -1, moon = ramp(DUSK, -14, height);
  return {
    mix: { day, sunset, night }, clock: hourOf(now),
    from: isSun ? [azimuth, Math.max(height, LOWEST_SUN)] : MOON,
    direct: isSun ? ramp(-1, 5, height) : moon,
    disc: height > DUSK ? { from: [azimuth, height], share: ramp(DUSK, -2, height) } : { from: MOON, share: moon },
  };
}
