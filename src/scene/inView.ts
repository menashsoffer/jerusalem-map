export interface Spot3 { x: number; y: number; z: number }
export interface InView {
  /** Before every choice. matrix: projection * view, 16 numbers, column by column. pixels: how many pixels one metre takes at one metre from the eye. stepM and turn: how far, in metres and in radians, the eye may move on before the next choice; what could come into the picture on the way counts too. */
  set(matrix: ArrayLike<number>, eye: Spot3, pixels: number, stepM?: number, turn?: number): void;
  /** Whether a ball touches the picture and is at least 2 pixels wide. Within shadowM of the eye everything counts, because its shadow may fall into the picture. */
  sees(x: number, y: number, z: number, radius: number, shadowM?: number): boolean;
  /** Copies the matrices (16 numbers each) and colours (3 each) of the things in `list` that are seen, from place `from` on. centre and radius: the ball around the model, before its matrix. Returns the next free place. */
  pack(all: Float32Array, tint: Float32Array | null, list: ArrayLike<number>, count: number, centre: Spot3, radius: number, shadowM: number, into: Float32Array, tintInto: Float32Array | null, from: number): number;
}

export function createInView(): InView {
  // Five planes of the picture: left, right, bottom, top, near. Inside a plane a*x + b*y + c*z + d >= 0,
  // and (a, b, c) is already one metre long, so the value is a distance in metres.
  const px = new Float64Array(5), py = new Float64Array(5), pz = new Float64Array(5), pd = new Float64Array(5), m = new Float64Array(16);
  let ex = 0, ey = 0, ez = 0, wide = 1, step = 0, angle = 0;
  const plane = (i: number, a: number, b: number, c: number, d: number): void => {
    const len = Math.sqrt(a * a + b * b + c * c) || 1;
    px[i] = a / len; py[i] = b / len; pz[i] = c / len; pd[i] = d / len;
  };
  const inside = (x: number, y: number, z: number, radius: number, shadowM: number): boolean => {
    const dx = x - ex, dy = y - ey, dz = z - ez;
    const far = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (far <= shadowM) return true; // its shadow may fall into the picture
    const w = m[3] * x + m[7] * y + m[11] * z + m[15]; // metres in front of the eye; what is behind is caught by the near plane
    if (w > 0 && radius * wide < w) return false; // narrower than two pixels: 2 * radius * wide / w < 2
    const room = radius + step + angle * far;
    for (let i = 0; i < 5; i++) if (px[i] * x + py[i] * y + pz[i] * z + pd[i] < -room) return false;
    return true;
  };
  return {
    set(matrix: ArrayLike<number>, eye: Spot3, pixels: number, stepM: number = 0, turn: number = 0): void {
      step = stepM; angle = turn;
      for (let i = 0; i < 16; i++) m[i] = matrix[i];
      ex = eye.x; ey = eye.y; ez = eye.z; wide = pixels;
      plane(0, m[3] + m[0], m[7] + m[4], m[11] + m[8], m[15] + m[12]); // left: row four plus row one
      plane(1, m[3] - m[0], m[7] - m[4], m[11] - m[8], m[15] - m[12]); // right
      plane(2, m[3] + m[1], m[7] + m[5], m[11] + m[9], m[15] + m[13]); // bottom: row four plus row two
      plane(3, m[3] - m[1], m[7] - m[5], m[11] - m[9], m[15] - m[13]); // top
      plane(4, m[3] + m[2], m[7] + m[6], m[11] + m[10], m[15] + m[14]); // near
    },
    sees(x: number, y: number, z: number, radius: number, shadowM: number = 0): boolean {
      return inside(x, y, z, radius, shadowM);
    },
    pack(all: Float32Array, tint: Float32Array | null, list: ArrayLike<number>, count: number, centre: Spot3, radius: number, shadowM: number, into: Float32Array, tintInto: Float32Array | null, from: number): number {
      const cx = centre.x, cy = centre.y, cz = centre.z, colours = tint !== null && tintInto !== null ? tint : null;
      let at = from;
      for (let k = 0; k < count; k++) {
        const i = list[k], o = i * 16, a0 = all[o], a1 = all[o + 1], a2 = all[o + 2];
        const x = a0 * cx + all[o + 4] * cy + all[o + 8] * cz + all[o + 12];
        const y = a1 * cx + all[o + 5] * cy + all[o + 9] * cz + all[o + 13];
        const z = a2 * cx + all[o + 6] * cy + all[o + 10] * cz + all[o + 14];
        if (!inside(x, y, z, radius * Math.sqrt(a0 * a0 + a1 * a1 + a2 * a2), shadowM)) continue;
        const t = at * 16;
        for (let j = 0; j < 16; j++) into[t + j] = all[o + j];
        if (colours !== null && tintInto !== null) { const c = i * 3, d = at * 3; tintInto[d] = colours[c]; tintInto[d + 1] = colours[c + 1]; tintInto[d + 2] = colours[c + 2]; }
        at++;
      }
      return at;
    },
  };
}
