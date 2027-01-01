export type Use = "home" | "office" | "shop";
function bump(hour: number, center: number, width: number): number {
  const d = ((((hour - center + 12) % 24) + 24) % 24) - 12;
  const r = d / width;
  return Math.exp(-r * r);
}
/** Share of the windows that are lit, by the hour in Jerusalem, 0 to 24. */
export function litShare(use: Use, hour: number): number {
  const h = ((hour % 24) + 24) % 24;
  if (use === "home") {
    return 0.05 + 0.16 * bump(h, 6.5, 1.3) + 0.58 * bump(h, 20.0, 2.6);
  }
  if (use === "office") {
    return 0.05 + 0.72 * bump(h, 12.5, 4.2);
  }
  return 0.08 + 0.72 * bump(h, 15.5, 4.8);
}
/** `seed`: from 0 to 1, always the same for the same window. */
export function isLit(seed: number, use: Use, hour: number): boolean {
  return seed < litShare(use, hour);
}
/** The same, 0 or 1: float litWindow(float seed, float use, float hour). use: 0 home, 1 office, 2 shop. */
export const WINDOW_GLSL = `float litWindow(float seed, float use, float hour) {
  float h = mod(hour, 24.0);
  float dM = (mod(h - 6.5 + 12.0, 24.0) - 12.0) / 1.3;
  float dE = (mod(h - 20.0 + 12.0, 24.0) - 12.0) / 2.6;
  float dO = (mod(h - 12.5 + 12.0, 24.0) - 12.0) / 4.2;
  float dS = (mod(h - 15.5 + 12.0, 24.0) - 12.0) / 4.8;
  float home = 0.05 + 0.16 * exp(-dM * dM) + 0.58 * exp(-dE * dE);
  float office = 0.05 + 0.72 * exp(-dO * dO);
  float shop = 0.08 + 0.72 * exp(-dS * dS);
  float share = use < 0.5 ? home : (use < 1.5 ? office : shop);
  return step(seed, share);
}`.trim();
