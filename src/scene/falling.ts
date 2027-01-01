import { Color, InstancedBufferAttribute, InstancedBufferGeometry, Mesh, PlaneGeometry, ShaderMaterial, Vector2 } from "three";
import { AMOUNT, DROP_GLSL, dropSeeds } from "./weatherLook";

export interface Falling {
  mesh: Mesh;
  /** `rain` and `snow`: how dense, 0 to 1. `air`: the colour of the haze. `wind`: metres per second along x and z. */
  show(rain: number, snow: number, air: string, wind: readonly [number, number]): void;
  /** `isNear`: the eye is low enough to see single drops. */
  step(seconds: number, isNear: boolean): void;
}

/** The clock starts again after this many seconds, while the numbers on the graphics card are still exact. */
const ROUND_S = 3600;

/** Rain and snow around the eye in one drawing call. All movement is worked out on the graphics card. */
export function createFalling(quality: "high" | "low"): Falling {
  const card = new PlaneGeometry(1, 1), geometry = new InstancedBufferGeometry();
  geometry.index = card.index;
  geometry.setAttribute("position", card.getAttribute("position"));
  geometry.setAttribute("seed", new InstancedBufferAttribute(dropSeeds(AMOUNT[quality]), 4));
  geometry.instanceCount = 0;
  const uniforms = { time: { value: 0 }, isSnow: { value: 0 }, wind: { value: new Vector2() }, tint: { value: new Color() } };
  const mesh = new Mesh(geometry, new ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms,
    vertexShader: `
      attribute vec4 seed; uniform float time; uniform float isSnow; uniform vec2 wind;
      varying vec2 vCard; varying float vSeen;
      ${DROP_GLSL}
      void main() {
        vec3 middle = dropAt(seed, time, cameraPosition, wind, isSnow), toEye = cameraPosition - middle;
        float away = max(length(toEye), 0.01);
        vec3 along = normalize(vec3(wind.x * 0.35, -(7.5 + seed.w * 2.5), wind.y * 0.35));
        vec3 side = normalize(cross(along, toEye / away) + vec3(1e-5));
        vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        // Far drops stay about a point wide, or they would flicker.
        vec3 streak = along * position.y * (0.35 + 0.3 * seed.w) + side * position.x * max(0.008, away * 0.0014);
        vec3 flake = (right * position.x + up * position.y) * max(0.022 + 0.02 * seed.w, away * 0.0022);
        vCard = position.xy * 2.0;
        vSeen = smoothstep(0.6, 2.0, away) * smoothstep(25.0, 14.0, away);
        gl_Position = projectionMatrix * viewMatrix * vec4(middle + mix(streak, flake, isSnow), 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint; uniform float isSnow; varying vec2 vCard; varying float vSeen;
      void main() {
        float streak = (1.0 - abs(vCard.x)) * (1.0 - vCard.y * vCard.y) * 0.5, flake = smoothstep(1.0, 0.35, length(vCard)) * 0.85;
        gl_FragColor = vec4(tint, mix(streak, flake, isSnow) * vSeen);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.name = "falling";
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  mesh.visible = false;
  return {
    mesh,
    show: (rain, snow, air, [x, z]) => {
      uniforms.isSnow.value = snow > rain ? 1 : 0;
      geometry.instanceCount = Math.round(AMOUNT[quality] * Math.max(rain, snow));
      uniforms.wind.value.set(x, z);
      // A little lighter than the air behind it, by day and by night.
      uniforms.tint.value.set(air).lerp(new Color("#ffffff"), snow > rain ? 0.7 : 0.35);
    },
    step: (seconds, isNear) => {
      uniforms.time.value = (uniforms.time.value + seconds) % ROUND_S;
      mesh.visible = isNear && geometry.instanceCount > 0;
    },
  };
}
