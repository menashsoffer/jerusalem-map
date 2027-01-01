import { Color, DirectionalLight, Fog, HemisphereLight, PMREMGenerator, Scene, Vector3, type Texture, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { HAZE, useHaze } from "./haze";
import type { Hour, Moment } from "./moment";
import { createSky, type SkyLook } from "./sky";
import type { WeatherLook } from "./weatherLook";

interface Painted extends Omit<SkyLook, "gloom"> {
  sunColour: string; sunPower: number;
  skyLight: string; groundLight: string; ambient: number; mirror: number;
  night: number; exposure: number;
}

// By day the pale stone throws much light back, so the shaded side of a street stays bright and warm.
const MOODS: Record<Hour, Painted> = {
  day: {
    sunColour: "#fff1d9", sunPower: 3.9, skyLight: "#d6e0ec", groundLight: "#d8bd94", ambient: 2.1, mirror: 0.55,
    zenith: "#3377c8", horizon: "#c3d8e8", glow: "#fff0cf", clouds: 0.5, stars: 0, night: 0, exposure: 0.78,
  },
  sunset: {
    sunColour: "#ff9d55", sunPower: 4, skyLight: "#a9aed0", groundLight: "#a77a58", ambient: 0.85, mirror: 0.6,
    zenith: "#4c6aa6", horizon: "#f0b98a", glow: "#ff9a4d", clouds: 0.56, stars: 0.05, night: 0.3, exposure: 0.88,
  },
  night: {
    sunColour: "#9fb6e6", sunPower: 0.42, skyLight: "#3d5080", groundLight: "#3f3a3a", ambient: 1.15, mirror: 1.1,
    zenith: "#070d1d", horizon: "#1d2942", glow: "#6d86b8", clouds: 0.4, stars: 1, night: 1, exposure: 1.05,
  },
};
const HOURS: readonly Hour[] = ["day", "sunset", "night"];
type Colours = "sunColour" | "skyLight" | "groundLight" | "zenith" | "horizon" | "glow";
type Numbers = "sunPower" | "ambient" | "mirror" | "clouds" | "stars" | "night" | "exposure";

const colourOf = (mix: Moment["mix"], of: (hour: Hour) => string): string => {
  const sum = new Color(0, 0, 0), part = new Color();
  for (const hour of HOURS) sum.add(part.set(of(hour)).multiplyScalar(mix[hour]));
  return `#${sum.getHexString()}`;
};
const numberOf = (mix: Moment["mix"], of: (hour: Hour) => number): number => HOURS.reduce((sum, hour) => sum + of(hour) * mix[hour], 0);
export type Mood = Record<Colours | "haze", string> & Record<Numbers | "density" | "falloffM" | "gloom", number>;
/** The look of a moment between the three that were painted by hand. */
export function moodOf({ mix }: Moment): Mood {
  const colour = (key: Colours): string => colourOf(mix, (hour) => MOODS[hour][key]), number = (key: Numbers): number => numberOf(mix, (hour) => MOODS[hour][key]);
  return {
    sunColour: colour("sunColour"), skyLight: colour("skyLight"), groundLight: colour("groundLight"), zenith: colour("zenith"), horizon: colour("horizon"), glow: colour("glow"),
    sunPower: number("sunPower"), ambient: number("ambient"), mirror: number("mirror"), clouds: number("clouds"), stars: number("stars"), night: number("night"), exposure: number("exposure"),
    haze: colourOf(mix, (hour) => HAZE[hour].colour), density: numberOf(mix, (hour) => HAZE[hour].density), falloffM: numberOf(mix, (hour) => HAZE[hour].falloffM), gloom: 0,
  };
}

/** The sun at its weakest, in a storm. */
const DULLEST = 0.12;
/** Takes the colour out of it, and some of the light. */
const dull = (colour: string, share: number, light = 1): string => {
  const own = new Color(colour), grey = own.r * 0.2126 + own.g * 0.7152 + own.b * 0.0722;
  return `#${own.lerp(new Color(grey, grey, grey * 1.04), share).multiplyScalar(light).getHexString()}`;
};
/** The same moment under other weather. A clear day keeps the light that was painted and loses only its clouds. */
export function under(mood: Mood, { clouds, sun, haze }: WeatherLook): Mood {
  const gloom = Math.min(1, (1 - sun) / (1 - DULLEST)), light = 1 - 0.3 * gloom;
  return {
    ...mood, clouds, gloom,
    zenith: dull(colourOfSky(mood, gloom), gloom * 0.8, light), horizon: dull(mood.horizon, gloom * 0.7, light), haze: dull(mood.haze, gloom * 0.7, light),
    glow: dull(mood.glow, gloom * 0.5, 1 - 0.9 * gloom), skyLight: dull(mood.skyLight, gloom * 0.6), groundLight: dull(mood.groundLight, gloom * 0.4),
    // What the clouds take from the sun comes back partly from the whole sky, so shadows melt away and the streets stay readable.
    sunPower: mood.sunPower * sun ** 1.7, ambient: mood.ambient * (1 + 0.45 * gloom), density: mood.density * haze,
  };
}
/** Under thick clouds the sky is about as bright above as at its edge. */
const colourOfSky = ({ zenith, horizon }: Mood, gloom: number): string => `#${new Color(zenith).lerp(new Color(horizon), gloom * 0.6).getHexString()}`;

function pointTo(direction: Vector3, [azimuth, height]: readonly [number, number]): void {
  const a = (azimuth * Math.PI) / 180, h = (height * Math.PI) / 180;
  direction.set(Math.sin(a) * Math.cos(h), Math.sin(h), -Math.cos(a) * Math.cos(h));
}

const LARGEST_SHADOW_M = 620;
const SMALLEST_SHADOW_M = 75;
const SUN_AWAY_M = 1100;
/** Small pictures of the sky that are kept. */
const MIRRORS = 4;
const DEPTH_M = 760;

export interface Light {
  show(moment: Moment, weather: WeatherLook | null): { night: number; exposure: number; air: string; density: number };
  /** Less haze, so that the colours of a data layer stay readable. */
  clear(isData: boolean): void;
  /** Keeps the shadows sharp around the place being looked at. */
  follow(target: Vector3, eye: Vector3): void;
  /** Keeps the sky centred on the eye. Call before every frame. */
  centre(eye: Vector3): void;
}

export function createLight(scene: Scene, renderer: WebGLRenderer, shadowSize: number, farM: number): Light {
  const sun = new DirectionalLight();
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowSize, shadowSize);
  sun.shadow.bias = -0.00003;
  const fill = new HemisphereLight();
  const sky = createSky(farM * 0.95);
  useHaze(farM);
  const fog = new Fog("#ffffff", 0, 1);
  scene.fog = fog;
  scene.add(sun, sun.target, fill, sky.mesh);
  const toSun = new Vector3(), toDisc = new Vector3();

  // Glass, cars and wet-looking stone mirror this small picture of the same sky.
  const mirrors = new Map<string, WebGLRenderTarget>();
  // Kept for good: building its shaders again for every light made the map stop for a moment while somebody drags the hour.
  const room = new Scene(), copy = createSky(100), generator = new PMREMGenerator(renderer);
  room.add(copy.mesh);
  const mirrorFor = (look: SkyLook, { mix, disc }: Moment, share: number): Texture => {
    // In steps, because the real light changes a little every minute.
    const key = [...HOURS.map((hour) => Math.round(mix[hour] * 10)), Math.round(disc.from[0] / 20), Math.round(share * 4), Math.round(look.clouds * 10), Math.round(look.gloom * 10)].join(), known = mirrors.get(key);
    if (known) return known.texture;
    for (const [old, mirror] of mirrors) if (mirrors.size >= MIRRORS) { mirror.dispose(); mirrors.delete(old); }
    copy.show(look, toDisc, share);
    const mirror = generator.fromScene(room, 0.02, 1, 200);
    mirrors.set(key, mirror);
    return mirror.texture;
  };

  return {
    show: (moment, weather) => {
      const plain = moodOf(moment), mood = weather ? under(plain, weather) : plain;
      // Behind thick clouds neither the sun nor the moon can be made out.
      const share = moment.disc.share * (1 - mood.gloom);
      pointTo(toSun, moment.from);
      pointTo(toDisc, moment.disc.from);
      sun.color.set(mood.sunColour);
      sun.intensity = mood.sunPower * moment.direct;
      fill.color.set(mood.skyLight);
      fill.groundColor.set(mood.groundLight);
      fill.intensity = mood.ambient;
      sky.show(mood, toDisc, share);
      scene.environment = mirrorFor(mood, moment, share);
      scene.environmentIntensity = mood.mirror;
      fog.color.set(mood.haze);
      fog.near = mood.density;
      fog.far = Math.sign(fog.far) * mood.falloffM;
      return { night: mood.night, exposure: mood.exposure, air: mood.haze, density: mood.density };
    },
    clear: (isData) => { fog.far = Math.abs(fog.far) * (isData ? -1 : 1); },
    follow: (target, eye) => {
      const reach = Math.min(LARGEST_SHADOW_M, Math.max(SMALLEST_SHADOW_M, target.distanceTo(eye) * 0.95));
      const { camera } = sun.shadow;
      camera.left = camera.bottom = -reach;
      camera.right = camera.top = reach;
      // A short range keeps the bias below the depth of a shop window.
      camera.near = SUN_AWAY_M - DEPTH_M;
      camera.far = SUN_AWAY_M + DEPTH_M;
      camera.updateProjectionMatrix();
      sun.shadow.normalBias = 0.035 + reach / 2200;
      sun.target.position.copy(target);
      sun.position.copy(target).addScaledVector(toSun, SUN_AWAY_M);
    },
    centre: (eye) => sky.mesh.position.copy(eye),
  };
}
