import { DirectionalLight, Fog, HemisphereLight, PMREMGenerator, Scene, Vector3, type Texture, type WebGLRenderer } from "three";
import { createSky, type SkyLook } from "./sky";

export type Hour = "day" | "sunset" | "night";

interface Mood extends SkyLook {
  sun: readonly [azimuth: number, height: number];
  sunColour: string; sunPower: number;
  skyLight: string; groundLight: string; ambient: number; mirror: number;
  haze: string; night: number; exposure: number;
}

// By day the pale stone throws much light back, so the shaded side of a street stays bright and warm.
const MOODS: Record<Hour, Mood> = {
  day: {
    sun: [218, 44], sunColour: "#fff1d9", sunPower: 3.9, skyLight: "#d6e0ec", groundLight: "#d8bd94", ambient: 2.1, mirror: 0.55,
    zenith: "#3377c8", horizon: "#c3d8e8", glow: "#fff0cf", haze: "#c6d6e0", clouds: 0.5, stars: 0, night: 0, exposure: 0.78,
  },
  sunset: {
    sun: [262, 11], sunColour: "#ff9d55", sunPower: 4, skyLight: "#a9aed0", groundLight: "#a77a58", ambient: 0.85, mirror: 0.6,
    zenith: "#4c6aa6", horizon: "#f0b98a", glow: "#ff9a4d", haze: "#dcab88", clouds: 0.56, stars: 0.05, night: 0.3, exposure: 0.88,
  },
  night: {
    sun: [150, 52], sunColour: "#9fb6e6", sunPower: 0.42, skyLight: "#3d5080", groundLight: "#3f3a3a", ambient: 1.15, mirror: 1.1,
    zenith: "#070d1d", horizon: "#1d2942", glow: "#6d86b8", haze: "#18223a", clouds: 0.4, stars: 1, night: 1, exposure: 1.05,
  },
};
const LARGEST_SHADOW_M = 620;
const SMALLEST_SHADOW_M = 75;
const SUN_AWAY_M = 1100;
const DEPTH_M = 760;

export interface Light {
  setHour(hour: Hour): { night: number; exposure: number };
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
  const fog = new Fog("#ffffff", 900, farM * 0.75);
  scene.fog = fog;
  scene.add(sun, sun.target, fill, sky.mesh);
  const toSun = new Vector3();

  // Glass, cars and wet-looking stone mirror this small picture of the same sky.
  const mirrors = new Map<Hour, Texture>();
  const mirrorFor = (hour: Hour): Texture => {
    const known = mirrors.get(hour);
    if (known) return known;
    const room = new Scene(), copy = createSky(100), generator = new PMREMGenerator(renderer);
    copy.show(MOODS[hour], toSun);
    room.add(copy.mesh);
    const { texture } = generator.fromScene(room, 0.02, 1, 200);
    generator.dispose();
    mirrors.set(hour, texture);
    return texture;
  };

  return {
    setHour: (hour) => {
      const mood = MOODS[hour];
      const azimuth = (mood.sun[0] * Math.PI) / 180, height = (mood.sun[1] * Math.PI) / 180;
      toSun.set(Math.sin(azimuth) * Math.cos(height), Math.sin(height), -Math.cos(azimuth) * Math.cos(height));
      sun.color.set(mood.sunColour);
      sun.intensity = mood.sunPower;
      fill.color.set(mood.skyLight);
      fill.groundColor.set(mood.groundLight);
      fill.intensity = mood.ambient;
      sky.show(mood, toSun);
      scene.environment = mirrorFor(hour);
      scene.environmentIntensity = mood.mirror;
      fog.color.set(mood.haze);
      return { night: mood.night, exposure: mood.exposure };
    },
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
