import type { HourChoice } from "../scene/moment";
import { HOURS, PARTS, type PartId } from "../ui/settingsMenu";

const KEY = "jerusalem-parts", HOUR_KEY = "jerusalem-hour";
/** Trees and lamps make the street. Whatever moves comes only when somebody wants it, so that the map opens fast. */
const AT_FIRST: readonly PartId[] = ["street"];

/** What this person had switched on the last time. Some pages keep nothing: then it is as at the first visit. */
export function readChoices(): Set<PartId> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (Array.isArray(kept)) return new Set(PARTS.flatMap(([id]) => (kept.includes(id) ? [id] : [])));
  } catch { /* As at the first visit. */ }
  return new Set(AT_FIRST);
}

export function keepChoices(chosen: ReadonlySet<PartId>): void {
  try { localStorage.setItem(KEY, JSON.stringify([...chosen])); } catch { /* It still works, only not the next time. */ }
}

/** The light that was chosen the last time. At the first visit it is the real light of this moment. */
export function readHour(): HourChoice {
  try {
    const kept = localStorage.getItem(HOUR_KEY);
    return HOURS.find(([hour]) => hour === kept)?.[0] ?? "now";
  } catch { return "now"; }
}

export function keepHour(hour: HourChoice): void {
  try { localStorage.setItem(HOUR_KEY, hour); } catch { /* It still works, only not the next time. */ }
}
