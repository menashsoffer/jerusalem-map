/** The part of the city that is drawn, in degrees. */
export const BBOX = { west: 35.205, east: 35.229, south: 31.7735, north: 31.7925 };

/** One reported position of one bus. */
export interface Fix {
  /** Tells buses apart. It is never shown and never stored. */
  bus: string;
  /** When the bus was there, in milliseconds. */
  time: number;
  lon: number;
  lat: number;
  /** The number that the Ministry of Transport gives to a line in one direction. */
  lineRef: number;
}

export interface LineName {
  /** The number on the bus. */
  short: string;
  /** Where it goes. Empty when the source does not say. */
  to: string;
  operator: string;
}

/**
 * connecting: no answer yet. live: positions keep coming. old: they stopped coming, or are late. quiet: the source works, no bus is here.
 * down: the source has never answered. recorded: `down`, and the recording plays instead.
 */
export type FeedState = "connecting" | "live" | "old" | "quiet" | "down" | "recorded";
