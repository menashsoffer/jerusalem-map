// The way from the street to the air and back, written by Grok for this map. Metres and radians: `yaw` runs from east to south, `pitch` above 0 looks up.
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number }
export interface Arc {
  seconds: number;
  /** share runs from 0 to 1. Outside of that: the nearer end. */
  at(share: number): Pose;
}

const BESIDE_M = 1.2, RISE_M = 15, MOST_RISES = 24;
type Point = { x: number; y: number; z: number };
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));
const ease = (t: number): number => { const u = clamp01(t); return u * u * (3 - 2 * u); };
const shortTurn = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
const copyPose = (pose: Pose): Pose => ({ x: pose.x, y: pose.y, z: pose.z, yaw: pose.yaw, pitch: pose.pitch });
const curve = (a: Point, b: Point, c: Point, d: Point, t: number): Point => {
  const u = 1 - t, uu = u * u, tt = t * t;
  return {
    x: uu * u * a.x + 3 * uu * t * b.x + 3 * u * tt * c.x + tt * t * d.x,
    y: uu * u * a.y + 3 * uu * t * b.y + 3 * u * tt * c.y + tt * t * d.y,
    z: uu * u * a.z + 3 * uu * t * b.z + 3 * u * tt * c.z + tt * t * d.z,
  };
};

/** Climb above the roofs, then fly across; landing is the reverse. */
export const planArc = (from: Pose, to: Pose, lowest: (x: number, z: number) => number, isCalm: boolean): Arc => {
  if (isCalm) return { seconds: 0, at: () => copyPose(to) };
  let roof = lowest(from.x, from.z);
  for (let i = 0; i <= 64; i++) roof = Math.max(roof, lowest(lerp(from.x, to.x, i / 64), lerp(from.z, to.z, i / 64)));
  let cruise = Math.max(from.y, to.y, roof + 2.4);
  const start: Point = { x: from.x, y: from.y, z: from.z }, end: Point = { x: to.x, y: to.y, z: to.z };
  const n = 200, walked = [0];
  const along = (): Point[] => {
    const rise: Point = { x: from.x, y: cruise, z: from.z }, fall: Point = { x: to.x, y: cruise, z: to.z };
    return Array.from({ length: n + 1 }, (_, i) => curve(start, rise, fall, end, i / n));
  };
  // Right beside either end stands the wall that somebody looks at from close by.
  const isFar = ({ x, z }: Point): boolean => Math.min(Math.hypot(x - from.x, z - from.z), Math.hypot(x - to.x, z - to.z)) > BESIDE_M;
  let points = along();
  // A higher middle makes both ends steeper, until no house is in the way.
  for (let i = 0; i < MOST_RISES && points.some((point) => isFar(point) && point.y < lowest(point.x, point.z) + 1); i++) {
    cruise += RISE_M;
    points = along();
  }
  for (let i = 1; i <= n; i++) walked.push(walked[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y, points[i].z - points[i - 1].z));
  const total = walked[n], yawDelta = shortTurn(from.yaw, to.yaw);
  const span = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z);
  return {
    seconds: Math.max(1.2, Math.min(4, 1.2 + span / 350)),
    at: (share: number): Pose => {
      if (share <= 0) return copyPose(from);
      if (share >= 1) return copyPose(to);
      const t = ease(share), want = t * total;
      let i = 1;
      while (i < n && walked[i] < want) i++;
      const gap = walked[i] - walked[i - 1];
      const u = gap === 0 ? 0 : (want - walked[i - 1]) / gap;
      return { x: lerp(points[i - 1].x, points[i].x, u), y: lerp(points[i - 1].y, points[i].y, u), z: lerp(points[i - 1].z, points[i].z, u), yaw: from.yaw + yawDelta * t, pitch: lerp(from.pitch, to.pitch, t) };
    },
  };
};
