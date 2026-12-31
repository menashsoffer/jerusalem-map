// Written by Instinct for this map. The first layer with real data, see docs/shelters.md.
/** x and z in metres. null = not given. accessible is never false: the source only says when a shelter is accessible. */
export interface Shelter { id: string; x: number; z: number; kind: "shelter" | "protected-space" | null; address: string; neighbourhood: string | null; people: number | null; areaM2: number | null; accessible: true | null }
export interface ShelterFile { credit: string; url: string; shelters: readonly Shelter[] }

const MONTHS = ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"];
const M2 = "\u05DE\u05F4\u05E8", KINDS = new Set(["shelter", "protected-space"]), MAX_DECIMETRES = 1e6; // the Hebrew short form of square metres; 100 km, far outside any real city

const fail: (why: string) => never = (why) => { throw new Error(why.slice(0, 110)); };
const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const text = (v: unknown, what: string): string => (typeof v === "string" && v.trim() !== "" ? v : fail(`${what} is missing`));

/** Throws an Error with a short reason when the file is broken or is not the real data. */
export function readShelters(json: unknown): ShelterFile {
  if (!isRecord(json)) fail("the file is not an object");
  const source = json.source, raw = json.shelters;
  if (!isRecord(source)) fail("the source is missing");
  if (source.isDemo !== false) fail("this is demo data, not the real file");
  const publisher = text(source.publisher, "the publisher");
  const asOf = text(source.asOf, "the date");
  const month = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(asOf);
  if (month === null) fail("the date is not year-month");
  const url = text(source.url, "the link");
  if (!/^https?:\/\/[^\s]+$/.test(url)) fail("the link is not a web address");
  const licence = text(source.licence, "the licence");
  if (!Array.isArray(raw)) fail("there is no list of shelters");
  const seen = new Set<string>(), shelters: Shelter[] = [];
  raw.forEach((item: unknown, at: number) => {
    const where = `shelter ${at + 1}`;
    if (!isRecord(item)) fail(`${where} is not a record`);
    const id = text(item.id, `${where}: the id`);
    if (seen.has(id)) fail(`${where}: the id ${id} appears twice`);
    seen.add(id);
    const num = (v: unknown, what: string, max: number): number => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= max ? v : fail(`${where}: ${what}`));
    const optional = (v: unknown, what: string, good: (n: number) => boolean): number | null => {
      if (v === null || v === undefined) return null;
      if (typeof v !== "number" || !Number.isFinite(v) || !good(v)) fail(`${where}: ${what}`);
      return v;
    };
    const kind = item.kind === null || item.kind === undefined ? null : KINDS.has(String(item.kind)) ? (item.kind as "shelter" | "protected-space") : fail(`${where}: the kind`);
    const neighbourhood = item.neighbourhood === null || item.neighbourhood === undefined ? null : text(item.neighbourhood, `${where}: the neighbourhood`);
    if (item.accessible !== null && item.accessible !== undefined && item.accessible !== true) fail(`${where}: access is only ever given as yes`);
    shelters.push({
      id,
      x: num(item.x, "the x is not a number", MAX_DECIMETRES) / 10,
      z: num(item.z, "the z is not a number", MAX_DECIMETRES) / 10,
      kind,
      address: text(item.address, `${where}: the address`),
      neighbourhood,
      people: optional(item.people, "the number of people", (n) => Number.isInteger(n) && n > 0),
      areaM2: optional(item.areaM2, "the area", (n) => n > 0),
      accessible: item.accessible === true ? true : null,
    });
  });
  return { credit: `מקלטים: ${publisher}, ${MONTHS[Number(month[2]) - 1]} ${month[1]}, ${licence.split("-")[0]}`, url, shelters };
}

/** The lines of the card, in Hebrew. */
export function shelterFacts(shelter: Shelter): readonly { label: string; value: string }[] {
  const n = (v: number): string => v.toLocaleString("en-US");
  return [
    { label: "סוג", value: shelter.kind === "shelter" ? "מקלט" : shelter.kind === "protected-space" ? "מחסה" : "לא צוין" },
    { label: "כתובת", value: shelter.neighbourhood === null ? shelter.address : `${shelter.address}, ${shelter.neighbourhood}` },
    { label: "מקום ל", value: shelter.people === null ? "לא צוין" : `${n(shelter.people)} איש` },
    { label: "שטח", value: shelter.areaM2 === null ? "לא צוין" : `${n(shelter.areaM2)} ${M2}` },
    { label: "נגישות", value: shelter.accessible === true ? "נגיש" : "לא ידוע" },
  ];
}
