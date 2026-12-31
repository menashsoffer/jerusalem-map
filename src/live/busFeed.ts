import { BBOX, type FeedState, type Fix, type LineName } from "./liveTypes";

/** Open Bus Stride, run by the Public Knowledge Workshop. It passes on what the Ministry of Transport publishes, needs no key and may be read from any page. */
export const API = "https://open-bus-stride-api.hasadna.org.il";
/** The source has a new picture of the country about once a minute, so asking more often brings nothing. */
const POLL_MS = 60_000;
/** Pages that block other sites, such as a sandboxed preview, fail at once every time. After a few such failures there is no use in trying often. */
const BLOCKED_MS = 600_000;
const BLOCKED_AFTER = 3;
/** The operator of the light rail. It hardly ever reports, and a tram must not be drawn as a bus. */
const LIGHT_RAIL = 21;
const SLOWEST_MS = 480_000;
const TIMEOUT_MS = 25_000;
/** The first question goes back this far. Usually the newest positions are about 6 minutes old. */
const FIRST_MS = 12 * 60_000;
/** In the evening of 2026-12-31 they were 12 minutes old and falling behind. When the answer holds too little, the question goes back this far. The source gives the newest rows first, so LIMIT keeps the answer small. */
const WIDE_MS = 60 * 60_000, SLOW_MS = 8 * 60_000;
/** Positions arrive a little out of order, so each question goes back this far before the newest one. */
const OVERLAP_MS = 100_000;
/** An older newest position than this is called late on screen. The buses keep moving all the same. */
const LATE_MS = 20 * 60_000;
/** Without a new position for this long, it is time to ask whether the street is empty. It is, when the source has a picture that is this much newer than the last bus. */
const EMPTY_MS = 12 * 60_000, NEWER_MS = 5 * 60_000;
const LIMIT = 1500;

export interface Feed {
  readonly state: FeedState;
  /** The time of the newest position, in milliseconds. 0 when there is none. */
  readonly newest: number;
  nameOf(lineRef: number): LineName | null;
  /** Asks once. Never throws: a failure only changes the state. */
  poll(): Promise<void>;
  /** Milliseconds to wait before the next question. */
  wait(): number;
}

interface Tools { fetchJson(url: string, timeoutMs: number): Promise<unknown>; now(): number; onFixes(fixes: readonly Fix[]): void }

const isRow = (row: unknown): row is Record<string, unknown> => typeof row === "object" && row !== null;
const rowsOf = (answer: unknown): Record<string, unknown>[] => {
  if (!Array.isArray(answer)) throw new Error("The bus source did not answer with a list");
  return answer.filter(isRow);
};
const ask = (path: string, values: Record<string, string | number>): string => `${API}/${path}?${new URLSearchParams(Object.entries(values).map(([key, value]) => [key, String(value)]))}`;
/** The day in Jerusalem, as 2026-12-31. */
const dayOf = (time: number): string => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jerusalem" }).format(time);

/** Reads the answer of siri_vehicle_locations/list. The same bus can be listed under two rides: the one that set out last counts. */
export function readFixes(answer: unknown, now: number): Fix[] {
  const best = new Map<string, Fix & { setOut: number }>();
  for (const row of rowsOf(answer)) {
    const time = Date.parse(String(row.recorded_at_time)), lon = Number(row.lon), lat = Number(row.lat), lineRef = Number(row.siri_route__line_ref);
    const vehicle = row.siri_ride__vehicle_ref ?? `ride ${String(row.siri_ride__id)}`, setOut = Date.parse(String(row.siri_ride__scheduled_start_time)) || 0;
    if (!Number.isFinite(time) || time > now + 60_000 || !(lon >= BBOX.west && lon <= BBOX.east && lat >= BBOX.south && lat <= BBOX.north) || !Number.isFinite(lineRef) || Number(row.siri_route__operator_ref) === LIGHT_RAIL) continue;
    const bus = `${String(row.siri_route__operator_ref)}/${String(vehicle)}`, key = `${bus}/${time}`, known = best.get(key);
    // A ride that has not begun yet loses to the one that the bus is on.
    const rank = setOut > time + 300_000 ? -setOut : setOut;
    if (!known || rank > known.setOut) best.set(key, { bus, time, lon, lat, lineRef, setOut: rank });
  }
  return [...best.values()].map(({ setOut: _, ...fix }) => fix).sort((a, b) => a.time - b.time);
}

/** "origin-city<->destination-city-1#" gives the destination. Its city is left out when it is Jerusalem. */
export function destinationOf(longName: string): string {
  const parts = (longName.split("<->")[1] ?? "").split("-");
  if (parts.length < 3) return "";
  const city = parts[parts.length - 2].trim(), stop = parts.slice(0, -2).join("-").trim();
  return city === "ירושלים" ? stop : `${stop}, ${city}`;
}

export function createBusFeed({ fetchJson, now, onFixes }: Tools): Feed {
  const names = new Map<number, LineName>(), asked = new Set<number>();
  let answered = 0, newest = 0, fails = 0, isQuiet = false, isLate = false, instantFails = 0, reach = FIRST_MS;

  const learnNames = async (fixes: readonly Fix[]): Promise<void> => {
    const missing = [...new Set(fixes.map(({ lineRef }) => lineRef))].filter((line) => !asked.has(line));
    if (missing.length === 0) return;
    missing.forEach((line) => asked.add(line));
    try {
      const answer = await fetchJson(ask("gtfs_routes/list", { limit: LIMIT, line_refs: missing.join(","), date_from: dayOf(now() - 86_400_000), date_to: dayOf(now()), order_by: "date asc" }), TIMEOUT_MS);
      for (const row of rowsOf(answer)) names.set(Number(row.line_ref), { short: String(row.route_short_name ?? ""), to: destinationOf(String(row.route_long_name ?? "")), operator: String(row.agency_name ?? "") });
    } catch {
      missing.forEach((line) => asked.delete(line));
    }
  };
  /** Tells an empty street from a source that stopped or fell behind: is its last picture of the whole country recent, and newer than the last bus? */
  const isStreetEmpty = async (last: number): Promise<boolean> => {
    const rows = rowsOf(await fetchJson(ask("siri_snapshots/list", { limit: 5, order_by: "id desc" }), TIMEOUT_MS));
    return rows.some((row) => {
      const [year, month, day, hour, minute] = String(row.snapshot_id).split("/").map(Number);
      const taken = Date.UTC(year, month - 1, day, hour, minute);
      return row.etl_status === "loaded" && now() - taken < LATE_MS && taken - last > NEWER_MS;
    });
  };

  return {
    get state() {
      if (answered === 0) return fails === 0 ? "connecting" : "down";
      if (isQuiet && fails === 0) return "quiet";
      return newest > 0 && !isLate && fails < 2 ? "live" : "old";
    },
    get newest() { return newest; },
    nameOf: (lineRef) => names.get(lineRef) ?? null,
    wait: () => {
      // An empty street takes two questions, so they come half as often.
      if (fails === 0) return isQuiet ? POLL_MS * 2 : POLL_MS;
      return answered === 0 && instantFails >= BLOCKED_AFTER ? BLOCKED_MS : Math.min(SLOWEST_MS, POLL_MS * 2 ** (fails - 1));
    },
    poll: async () => {
      const start = now();
      const fixesSince = async (from: number): Promise<Fix[]> => readFixes(await fetchJson(ask("siri_vehicle_locations/list", {
        limit: LIMIT, order_by: "id desc", recorded_at_time_from: new Date(from).toISOString(), recorded_at_time_to: new Date(start + 60_000).toISOString(),
        lon__greater_or_equal: BBOX.west, lon__lower_or_equal: BBOX.east, lat__greater_or_equal: BBOX.south, lat__lower_or_equal: BBOX.north,
      }), TIMEOUT_MS), start);
      try {
        let fixes = await fixesSince(newest > start - WIDE_MS ? newest - OVERLAP_MS : start - (newest === 0 ? reach : WIDE_MS));
        if (newest === 0 && reach === FIRST_MS && (fixes[fixes.length - 1]?.time ?? 0) < start - SLOW_MS) {
          // Either the source is slow today or the street is empty. From here on one wide question tells.
          try {
            fixes = await fixesSince(start - WIDE_MS);
            reach = WIDE_MS;
          } catch (error) {
            // The source did answer, so it is late and not out of reach.
            answered = now();
            if (fixes.length === 0) throw error;
          }
        }
        const last = fixes[fixes.length - 1]?.time ?? 0, isNew = last > newest;
        isQuiet = (!isNew || newest === 0) && start - Math.max(last, newest) > EMPTY_MS && await isStreetEmpty(Math.max(last, newest));
        newest = Math.max(newest, last);
        // Judged when an answer comes, so that the line does not change back and forth between two answers.
        isLate = start - newest > LATE_MS;
        answered = now();
        fails = instantFails = 0;
        onFixes(fixes);
        await learnNames(fixes);
      } catch (error) {
        fails += 1;
        // An answer with an error code comes from the source itself, so the page is not blocked.
        instantFails = error instanceof TypeError && now() - start < 1500 ? instantFails + 1 : 0;
      }
    },
  };
}

export async function fetchJson(url: string, timeoutMs: number): Promise<unknown> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), credentials: "omit", referrerPolicy: "no-referrer" });
  if (!response.ok) throw new Error(`The bus source answered ${response.status}`);
  return response.json();
}
