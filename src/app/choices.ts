import { PARTS, type PartId } from "../ui/settingsMenu";

const KEY = "jerusalem-parts";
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
