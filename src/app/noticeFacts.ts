import type { City } from "../data/cityData";
import type { DemoCity } from "../data/demoCity";
import type { Fact, Notice } from "../findings/notices";

/** A long street is looked at every so often, so that what is beside its far end is found too. */
const LOOK_M = 80;

/** Which building, kindergarten or street a fact is about: the letter says what, the number says which. */
export const factAbout = (id: string): { kind: "calls" | "street" | "place" | "contradiction"; index: number } => {
  const kind = ({ c: "calls", s: "street", p: "place", f: "contradiction" } as const)[id[0]];
  if (!kind) throw new Error(`Not a fact: ${id}`);
  return { kind, index: Number.parseInt(id.slice(1), 10) };
};

/** The made-up data of the map as facts with a place. What is missing, and what belongs to a landmark, gives no fact. */
export function noticeFacts(city: City, demo: DemoCity, isCounted: (index: number) => boolean): Fact[] {
  const facts: Fact[] = [];
  demo.records.forEach((record, index) => {
    if (!isCounted(index)) return;
    const { x, z } = city.buildings[index].centre;
    if (record.residents && record.hotlineCalls > 0) facts.push({ id: `c${index}`, topic: "calls", x, z, amount: record.hotlineCalls, source: "מוקד 106 (דמה)", asOf: "2026-12-31" });
    if (record.findings.length > 0) facts.push({ id: `f${index}`, topic: "contradiction", x, z, amount: 1, source: "הצלבת נתונים (דמה)", asOf: "2026-12-31" });
  });
  demo.places.forEach(({ kind, x, z, children }, index) => { if (kind === "kindergarten") facts.push({ id: `p${index}`, topic: "children", x, z, amount: children, source: "גני ילדים (דמה)", asOf: "2026-12-31" }); });
  demo.cleaning.forEach((cleaning, index) => {
    if (!cleaning) return;
    const { line } = city.lines[index];
    const at = (x: number, z: number, step: number): void => { facts.push({ id: `s${index}@${step}`, topic: "not-cleaned", x, z, amount: cleaning.hoursAgo, source: "ניקיון רחובות (דמה)", asOf: "2026-12-31" }); };
    let step = 0;
    at(line[0], line[1], step++);
    for (let i = 2; i < line.length; i += 2) {
      const parts = Math.ceil(Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1]) / LOOK_M);
      for (let part = 1; part <= parts; part++) at(line[i - 2] + (line[i] - line[i - 2]) * part / parts, line[i - 1] + (line[i + 1] - line[i - 1]) * part / parts, step++);
    }
  });
  return facts;
}

/** The heaviest few, and at most `each` of one sort, so that one sort does not fill the list. They come heaviest first. */
export function fewOfEach(notices: readonly Notice[], most: number, each: number): Notice[] {
  const given = new Map<string, number>();
  return notices.filter(({ topics }) => {
    const sort = topics.join("+"), before = given.get(sort) ?? 0;
    given.set(sort, before + 1);
    return before < each;
  }).slice(0, most);
}
