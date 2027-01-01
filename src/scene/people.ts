// Written by Muse. Metres. x = forward, y = up from the ground, z = to the right. Poles and boxes stand on their y, a ball has its middle there.
export type Part = { x: number; y: number; z: number; colour: string; /** Another colour for each person. */ tint?: boolean; /** Legs and shoes: how far they swing for each metre below the hip. One side above 0, one below. */ swing?: number; /** Height of the hip, where a leg that swings stands still. */ hip?: number } & (
  | { shape: "box"; wide: number; high: number; deep: number }      // wide along x, deep along z
  | { shape: "pole"; high: number; below: number; above: number; sides: number }   // radius at the bottom and at the top
  | { shape: "ball"; radius: number; squash: number });             // squash: height against width
export interface Person { /** Part of all these people, the ten together 1. */ share: number; parts: readonly Part[] }

// Small builders for the repeated body parts. Every figure is still plain data.
const box = (x: number, y: number, z: number, wide: number, high: number, deep: number, colour: string): Part =>
  ({ shape: "box", x, y, z, wide, high, deep, colour });
const pole = (x: number, y: number, z: number, high: number, below: number, above: number, colour: string, tint = false): Part =>
  ({ shape: "pole", x, y, z, high, below, above, sides: 8, colour, ...(tint ? { tint } : {}) });
const ball = (x: number, y: number, z: number, radius: number, squash: number, colour: string): Part =>
  ({ shape: "ball", x, y, z, radius, squash, colour });
/** A leg with its shoe. */
const leg = (x: number, z: number, colour: string, swing: number, shoe: string, high: number): Part[] => [
  { shape: "pole", x, y: 0.05, z, high, below: 0.065, above: 0.09, sides: 8, colour, swing }, { ...box(x + 0.03, 0, z, 0.26, 0.08, 0.1, shoe), swing },
];
const legs = (x: number, colour: string, shoe = "#3b332c", swing = 0.42, high = 0.85): Part[] => [...leg(x, -0.11, colour, swing, shoe, high), ...leg(x, 0.11, colour, -swing, shoe, high)];
/** Under a long skirt or coat the steps are shorter and the legs end inside, so that none comes through the cloth. */
const hiddenLegs = (colour: string, shoe?: string): Part[] => legs(0, colour, shoe, 0.2, 0.5);
const childLeg = (z: number, swing: number): Part[] => [
  { shape: "pole", x: 0, y: 0.04, z, high: 0.52, below: 0.045, above: 0.06, sides: 8, colour: "#3e6e8e", swing, hip: 0.56 }, { ...box(0.03, 0, z, 0.19, 0.06, 0.08, "#c94f42"), swing, hip: 0.56 },
];
const catLeg = (x: number, z: number, colour: string, swing: number): Part => ({ shape: "pole", x, y: 0, z, high: 0.22, below: 0.03, above: 0.035, sides: 6, colour, swing, hip: 0.22 });
const torso = (x: number): Part => pole(x, 0.86, 0, 0.64, 0.19, 0.16, "#ffffff", true);
const arm = (x: number, z: number, colour: string): Part => pole(x, 0.9, z, 0.54, 0.05, 0.045, colour);
const arms = (x: number, colour: string): Part[] => [arm(x, -0.23, colour), arm(x, 0.23, colour)];
const head = (x: number, colour: string): Part => ball(x, 1.62, 0, 0.115, 1.05, colour);
const skin = "#c98d64", skinLight = "#e0ac82", skinDeep = "#8a5a3b", hair = "#3a2a20", grey = "#b8b2a8";

export type PersonKind = "sunHat" | "backpack" | "longSkirt" | "longCoat" | "headscarf" | "cane" | "child" | "stroller" | "bags" | "cat";

export const PEOPLE: Record<PersonKind, Person> = {
  // Wide straw brim and crown, bare legs below shorts: the hat reads from far away.
  sunHat: { share: 0.12, parts: [
    ...legs(0, skinLight, "#7a4a2b"), pole(0, 0.72, 0, 0.32, 0.24, 0.19, "#2e6f6a"),
    torso(0), ...arms(0, skinLight), head(0, skinLight),
    pole(0, 1.7, 0, 0.03, 0.27, 0.27, "#e3c878"), pole(0, 1.72, 0, 0.11, 0.13, 0.11, "#d9b95c"),
  ] },
  // A big pack behind the back, a cap brim in front: a walker or a student.
  backpack: { share: 0.14, parts: [
    ...legs(0, "#44546e"), torso(0), ...arms(0, skin), head(0, skin),
    box(-0.24, 0.95, 0, 0.18, 0.52, 0.34, "#c98a2d"), box(-0.34, 1.08, 0, 0.04, 0.3, 0.24, "#a96f22"),
    ball(0, 1.72, 0, 0.12, 0.55, "#37506e"), box(0.14, 1.69, 0, 0.18, 0.03, 0.18, "#37506e"),
  ] },
  // A long flared skirt to the ankles, hair down the back.
  longSkirt: { share: 0.12, parts: [
    ...hiddenLegs(skin, "#5a3a4a"), pole(0, 0.18, 0, 0.78, 0.34, 0.17, "#ffffff", true),
    torso(0), ...arms(0, skin), pole(-0.04, 1.46, 0, 0.3, 0.13, 0.12, hair), head(0, skin),
  ] },
  // A coat to the knees, a tall hat and a grey beard.
  longCoat: { share: 0.1, parts: [
    ...hiddenLegs("#2c2c30"), pole(0, 0.42, 0, 1.08, 0.29, 0.17, "#ffffff", true),
    ...arms(0, "#4a4a52"), head(0, skinLight), ball(0.07, 1.5, 0, 0.08, 1.35, grey),
    pole(0, 1.7, 0, 0.03, 0.19, 0.19, "#26262b"), pole(0, 1.72, 0, 0.16, 0.125, 0.12, "#26262b"),
  ] },
  // A headscarf with a drape over the shoulders, and a long dress.
  headscarf: { share: 0.12, parts: [
    ...hiddenLegs("#4a3550"), pole(0, 0.25, 0, 0.75, 0.3, 0.18, "#5d4470"),
    pole(-0.03, 1.2, 0, 0.44, 0.2, 0.15, "#7a9e7e"), torso(0), ...arms(0, "#5d4470"),
    ball(-0.01, 1.64, 0, 0.145, 1.15, "#7a9e7e"), head(0.05, skin),
  ] },
  // Leaning a little forward, one hand on a cane that reaches the ground.
  cane: { share: 0.07, parts: [
    ...legs(0, "#5a5248", undefined, 0.25), torso(0.06), arm(0.06, -0.23, "#6e6255"), arm(0.16, 0.23, "#6e6255"),
    head(0.1, skinLight), ball(0.06, 1.72, 0, 0.115, 0.6, grey),
    pole(0.34, 0, 0.28, 0.92, 0.022, 0.022, "#7a5a38"), box(0.27, 0.92, 0.27, 0.18, 0.04, 0.07, "#7a5a38"),
  ] },
  // Short legs, a big head for the height, and a cap.
  child: { share: 0.1, parts: [
    ...childLeg(-0.08, 0.45), ...childLeg(0.08, -0.45), pole(0, 0.54, 0, 0.4, 0.13, 0.11, "#ffffff", true),
    pole(0, 0.58, -0.16, 0.34, 0.035, 0.032, skin), pole(0, 0.58, 0.16, 0.34, 0.035, 0.032, skin),
    ball(0, 1.05, 0, 0.1, 1.05, skin), ball(0, 1.13, 0, 0.105, 0.55, "#c94f42"), box(0.12, 1.11, 0, 0.15, 0.025, 0.15, "#c94f42"),
  ] },
  // A parent behind, arms forward on the handle, a pram in front.
  stroller: { share: 0.08, parts: [
    ...legs(-0.18, "#3c4654", undefined, 0.35), torso(-0.18),
    box(0.05, 1.02, -0.2, 0.48, 0.07, 0.07, skinDeep), box(0.05, 1.02, 0.2, 0.48, 0.07, 0.07, skinDeep),
    head(-0.18, skinDeep), ball(-0.22, 1.7, 0, 0.11, 0.65, hair),
    box(0.3, 1.02, 0, 0.08, 0.05, 0.48, "#2c3138"),
    pole(0.38, 0.18, -0.2, 0.85, 0.025, 0.025, "#6a7078"), pole(0.38, 0.18, 0.2, 0.85, 0.025, 0.025, "#6a7078"),
    pole(0.95, 0.12, -0.2, 0.55, 0.025, 0.025, "#6a7078"), pole(0.95, 0.12, 0.2, 0.55, 0.025, 0.025, "#6a7078"),
    box(0.72, 0.62, 0, 0.72, 0.28, 0.46, "#31435e"), ball(0.48, 0.92, 0, 0.24, 0.8, "#42597a"),
    box(0.38, 0, -0.22, 0.22, 0.22, 0.06, "#22262c"), box(0.38, 0, 0.22, 0.22, 0.22, 0.06, "#22262c"),
    box(0.95, 0, -0.22, 0.22, 0.22, 0.06, "#22262c"), box(0.95, 0, 0.22, 0.22, 0.22, 0.06, "#22262c"),
  ] },
  // A heavy market bag in each hand, greens poking out of the top.
  bags: { share: 0.12, parts: [
    ...legs(0, "#6e4a3a"), torso(0), ...arms(0, skinDeep), head(0, skinDeep), ball(-0.09, 1.74, 0, 0.07, 1, hair),
    pole(0, 0.58, -0.28, 0.34, 0.018, 0.018, "#8a7a5a"), pole(0, 0.58, 0.28, 0.34, 0.018, 0.018, "#8a7a5a"),
    box(0, 0.18, -0.34, 0.34, 0.42, 0.2, "#b8543e"), box(0, 0.18, 0.34, 0.34, 0.42, 0.2, "#3e7a5e"),
    ball(-0.07, 0.63, -0.34, 0.07, 0.9, "#5e9e4a"), ball(0, 0.64, 0.34, 0.075, 0.9, "#7ab648"),
  ] },
  // A street cat: four swinging legs, ears up, tail up behind.
  cat: { share: 0.03, parts: [
    catLeg(0.18, -0.07, "#c97a3e", 0.4), catLeg(0.18, 0.07, "#c97a3e", -0.4), catLeg(-0.18, -0.07, "#b96e34", -0.4), catLeg(-0.18, 0.07, "#b96e34", 0.4),
    box(0.02, 0.2, 0, 0.58, 0.18, 0.2, "#d98a48"), box(0.02, 0.36, 0, 0.4, 0.03, 0.21, "#c97a3e"),
    ball(0.38, 0.39, 0, 0.1, 0.95, "#e09a55"),
    box(0.34, 0.43, -0.06, 0.05, 0.06, 0.04, "#c97a3e"), box(0.34, 0.43, 0.06, 0.05, 0.06, 0.04, "#c97a3e"),
    box(-0.3, 0.3, 0, 0.08, 0.16, 0.06, "#c97a3e"), box(-0.34, 0.4, 0, 0.16, 0.06, 0.06, "#e09a55"),
  ] },
};
