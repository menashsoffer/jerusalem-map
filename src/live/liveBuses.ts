import type { Guests } from "../life/guests";
import { LENGTHS } from "../scene/vehicles";
import type { Feed } from "./busFeed";
import type { RoadNet } from "./busRoads";
import { createBusTracks, type BusTracks, type ShownBus } from "./busTracks";
import type { FeedState, Fix, LineName } from "./liveTypes";

/** What public/data/buses.json holds. Times are seconds from `start`. */
export interface Recording {
  start: string;
  lines: Record<string, readonly [string, string, string]>;
  buses: readonly { line: number; fixes: readonly (readonly [number, number, number])[] }[];
}

export interface LiveBuses {
  guests: Guests;
  readonly shown: readonly ShownBus[];
  readonly state: FeedState;
  readonly isOn: boolean;
  /** The moment that the map shows now. Live buses are shown some minutes late, because their positions arrive late. */
  readonly shownTime: number;
  /** The newest position that the source gave. */
  readonly newest: number;
  nameOf(lineRef: number): LineName | null;
  setOn(isOn: boolean): void;
  /** Paused buses stand still. They only jump when new positions arrive. */
  setPaused(isPaused: boolean): void;
  /** Whether a new picture would show something new. */
  needsFrame(): boolean;
  /** Asks the source once, and starts the recording when there has never been an answer. */
  refresh(): Promise<void>;
}

const PLACES = 120;
const FAR = 1e6;
/** Until the next answer comes, and for the buses whose newest position is older than that of the others. */
const MARGIN_MS = 105_000;
const LAGS = 4;
/** How late the source is changes all the time. The clock of the map runs a little faster or slower to follow, and never goes back while a bus is on the map. */
const SLOWEST = 0.5, FASTEST = 1.5;
/** After a longer absence, such as a page that lay in the background, the map goes straight to the newest moment. */
const JUMP_MS = 60_000;
const FAR_BEHIND_MS = 300_000;
/** The map may run out of positions for this long before it says so. Answers do not come at an even pace. */
const GRACE_MS = 25_000;
/** The part of the recording in which most buses have a position. Seconds from its start. */
const RECORDED_FROM_S = 75, RECORDED_TO_S = 500;

export function readRecording({ start, buses }: Recording): Fix[] {
  const from = Date.parse(start);
  return buses.flatMap(({ line, fixes }, i) => fixes.map(([seconds, lon, lat]): Fix => ({ bus: `recorded ${i}`, time: from + seconds * 1000, lon, lat, lineRef: line })));
}

/** `feedOf` makes the client of the live source. Its positions go to the function that it gets. */
export function createLiveBuses(
  net: RoadNet, feedOf: (onFixes: (fixes: readonly Fix[]) => void) => Feed, loadRecording: () => Promise<Recording>, now: () => number = Date.now, stops: readonly { x: number; z: number }[] = [],
): LiveBuses {
  const vehicles = Array.from({ length: PLACES }, () => ({ kind: "bus" as const, colour: "#ffffff", length: LENGTHS.bus, x: FAR, z: FAR, turn: 0, key: "" }));
  const tracks: BusTracks = createBusTracks(net, undefined, stops), lags: number[] = [];
  let isOn = true, isPaused = false, recording: Recording | null = null, isRecordingAsked = false, shownTime = 0, isFresh = true, seen = 0, isChanged = false, count = 0;

  const feed = feedOf((fixes) => {
    if (fixes.length === 0) return;
    if (recording) { recording = null; tracks.clear(); isFresh = true; }
    tracks.add(fixes);
    isChanged = true;
  });
  const goal = (): number => now() - Math.max(...lags) - MARGIN_MS;
  /** Moves the shown moment on, and returns the seconds since the last picture. 0 means a jump. */
  const advance = (): number => {
    const time = now(), passed = time - seen;
    seen = time;
    if (recording) {
      const from = Date.parse(recording.start), isStart = isFresh || shownTime > from + RECORDED_TO_S * 1000 || passed > JUMP_MS;
      isFresh = false;
      shownTime = isStart ? from + RECORDED_FROM_S * 1000 : shownTime + passed;
      return isStart ? 0 : passed / 1000;
    }
    const left = goal() - shownTime - passed;
    if (isFresh || isPaused || passed > JUMP_MS || left > FAR_BEHIND_MS) {
      shownTime = isFresh ? goal() : Math.max(shownTime, goal());
      isFresh = false;
      return 0;
    }
    shownTime += passed * Math.max(SLOWEST, Math.min(FASTEST, 1 + left / 120_000));
    return passed / 1000;
  };
  const step = (): void => {
    const isKnown = recording !== null || lags.length > 0;
    if (isOn && isKnown && (!isPaused || isChanged || tracks.isBusy())) {
      // A paused recording stays at its moment.
      const seconds = recording && isPaused && !isFresh ? 0 : advance();
      tracks.step(shownTime, seconds);
      isChanged = false;
    }
    count = isOn && isKnown ? Math.min(PLACES, tracks.shown.length) : 0;
    vehicles.forEach((vehicle, i) => {
      const bus = i < count ? tracks.shown[i] : null;
      [vehicle.x, vehicle.z, vehicle.turn, vehicle.key] = bus ? [bus.x, bus.z, bus.turn, bus.bus] : [FAR, FAR, 0, ""];
    });
  };

  return {
    guests: { vehicles, get count() { return count; }, get isOn() { return isOn; }, step },
    get shown() { return tracks.shown.slice(0, count); },
    get state() {
      if (recording) return "recorded";
      // Once the map has caught up with the newest position, nothing more is coming, whatever the source says.
      return feed.state === "live" && !isFresh && shownTime > feed.newest + GRACE_MS ? "old" : feed.state;
    },
    get isOn() { return isOn; },
    get shownTime() { return shownTime; },
    get newest() { return feed.newest; },
    nameOf: (lineRef) => {
      const own = recording?.lines[String(lineRef)];
      return own ? { short: own[0], to: own[1], operator: own[2] } : feed.nameOf(lineRef);
    },
    setOn: (next) => { isOn = next; isChanged = true; },
    setPaused: (next) => { isPaused = next; seen = now(); },
    needsFrame: () => isOn && (recording !== null || lags.length > 0) && (!isPaused || isChanged || tracks.isBusy()),
    refresh: async () => {
      const before = feed.newest;
      await feed.poll();
      // Switched off while the source was being asked: nothing more is fetched.
      if (!isOn) return;
      // On an empty street the newest position is the last bus that passed, and says nothing about how late the source is.
      if (feed.newest > before && feed.state !== "quiet") {
        lags.push(Math.max(0, now() - feed.newest));
        if (lags.length > LAGS) lags.shift();
        // The source fell behind and the map ran past its newest position. With no bus on the map nobody sees the clock go back, and the buses return at once.
        if (count === 0 && !recording && shownTime > goal()) isFresh = true;
      }
      if (recording && feed.state === "quiet") { recording = null; tracks.clear(); isFresh = true; }
      if (feed.state !== "down" || isRecordingAsked) return;
      isRecordingAsked = true;
      try {
        const loaded = await loadRecording();
        if (feed.state !== "down") return;
        tracks.clear();
        tracks.add(readRecording(loaded));
        recording = loaded;
        shownTime = Date.parse(loaded.start) + RECORDED_FROM_S * 1000;
        isFresh = true;
        isChanged = true;
      } catch {
        isRecordingAsked = false;
      }
    },
  };
}
