import type { Vehicle } from "./traffic";

/** Vehicles that something outside the invented traffic moves, such as the real buses. */
export interface Guests {
  /** A fixed number of places. Those from `count` on are empty. */
  readonly vehicles: readonly Vehicle[];
  readonly count: number;
  /** While true, the invented buses stay away, so that every bus on the map is a real one. */
  readonly isOn: boolean;
  /** Called before every picture. */
  step(): void;
}

export const NO_GUESTS: Guests = { vehicles: [], count: 0, isOn: false, step: () => undefined };
