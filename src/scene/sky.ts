import { BackSide, Color, Mesh, ShaderMaterial, SphereGeometry, Vector3 } from "three";

export interface SkyLook { zenith: string; horizon: string; glow: string; clouds: number; stars: number; /** How much darker the clouds are than on a fine day, 0 to 1. */ gloom: number }

export interface Sky { mesh: Mesh; /** `share`: how clearly the sun or the moon stands at `toSun`. */ show(look: SkyLook, toSun: Vector3, share: number): void; dispose(): void }

/** The sky as one shader: colour by height, a glow around the sun, drifting cloud shapes and stars at night. */
export function createSky(radius: number): Sky {
  const uniforms = {
    zenith: { value: new Color() }, horizon: { value: new Color() }, glow: { value: new Color() }, toSun: { value: new Vector3() },
    clouds: { value: 0 }, stars: { value: 0 }, gloom: { value: 0 }, share: { value: 1 },
  };
  const mesh = new Mesh(new SphereGeometry(radius, 48, 24), new ShaderMaterial({
    side: BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms,
    vertexShader: "varying vec3 direction; void main() { direction = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `
      uniform vec3 zenith; uniform vec3 horizon; uniform vec3 glow; uniform vec3 toSun; uniform float clouds; uniform float stars; uniform float share; uniform float gloom;
      varying vec3 direction;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) {
        vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      float layers(vec2 p) {
        float sum = 0.0, size = 0.5;
        for (int i = 0; i < 5; i++) { sum += noise(p) * size; p = mat2(1.6, 1.2, -1.2, 1.6) * p; size *= 0.5; }
        return sum;
      }
      void main() {
        vec3 d = normalize(direction);
        float up = clamp(d.y, 0.0, 1.0), toward = max(dot(d, toSun), 0.0);
        vec3 colour = mix(horizon, zenith, pow(clamp(up * 1.25, 0.0, 1.0), 0.6));
        colour += glow * (0.28 * pow(toward, 6.0) + 0.5 * pow(toward, 90.0)) * (1.0 - stars * 0.8) * share;
        colour = mix(colour, vec3(1.0, 0.97, 0.9), smoothstep(0.99955, 0.9998, toward) * share);
        vec2 p = d.xz / (up + 0.13);
        float cover = smoothstep(1.0 - clouds, 1.22 - clouds, layers(p * 0.9 + 4.0)) * smoothstep(0.02, 0.2, d.y);
        float lit = 0.72 + 0.28 * smoothstep(-0.05, 0.12, layers(p * 0.9 + 4.0) - layers(p * 0.9 + 4.0 + toSun.xz * 0.12 * share));
        colour = mix(colour, mix(vec3(lit), horizon * 1.05 + glow * 0.12, 0.35 + 0.3 * gloom) * mix(1.0, 0.2, stars) * (1.0 - 0.3 * gloom), cover * mix(0.75, 0.92, gloom));
        vec2 spot = d.xz / (up + 0.4) * 130.0, cell = floor(spot);
        colour += stars * step(0.982, hash(cell)) * smoothstep(0.16, 0.02, length(fract(spot) - 0.5)) * smoothstep(0.05, 0.4, d.y) * (0.25 + 0.6 * hash(cell + 7.0)) * (1.0 - cover);
        gl_FragColor = vec4(colour, 1.0);
        #include <colorspace_fragment>
      }`,
  }));
  mesh.renderOrder = -1;
  mesh.frustumCulled = false;
  return {
    mesh,
    dispose: () => { mesh.geometry.dispose(); (mesh.material as ShaderMaterial).dispose(); },
    show: (look, toSun, share) => {
      uniforms.zenith.value.set(look.zenith);
      uniforms.horizon.value.set(look.horizon);
      uniforms.glow.value.set(look.glow);
      uniforms.toSun.value.copy(toSun);
      uniforms.clouds.value = look.clouds;
      uniforms.stars.value = look.stars;
      uniforms.gloom.value = look.gloom;
      uniforms.share.value = share;
    },
  };
}
