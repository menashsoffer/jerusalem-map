import { Color, Group, InstancedMesh, Matrix4, type BufferGeometry, type Material, type MeshStandardMaterial } from "three";
import type { Cabin } from "../life/boarding";
import { doorLeafModel, passengerModel, STANDS_HIGHER_M } from "./cabinShapes";
import { setPose } from "./scatter";

export interface CabinLayer { group: Group; /** `poseOf` puts the matrix of a cabin's vehicle into its second argument. */ draw(cabins: readonly Cabin[], poseOf: (cabin: Cabin, into: Matrix4) => void): void }

const CLOTHES = ["#3b4a6b", "#e8e4da", "#8a3a40", "#4a6b5b", "#a8987a", "#2c2f36", "#b4c0cb", "#c9a34f", "#6b5a7c", "#d9d6d0"].map((colour) => new Color(colour));
/** An open leaf slides this share of its width aside, and this far out. */
const SLIDE = 0.94, OUT_M = 0.055;

/** Doors, glass and the people at the windows of the vehicles near by: three draw calls for all of them. */
export function createCabins(objects: MeshStandardMaterial, glass: Material, amount: { people: number; leaves: number; panes: number }, boxModel: BufferGeometry): CabinLayer {
  const group = new Group(), vehicle = new Matrix4(), part = new Matrix4();
  const add = (geometry: BufferGeometry, material: Material, count: number): InstancedMesh => {
    const mesh = new InstancedMesh(geometry, material, count);
    mesh.frustumCulled = false;
    mesh.receiveShadow = material === objects;
    mesh.count = 0;
    group.add(mesh);
    return mesh;
  };
  const people = add(passengerModel(), objects, amount.people), leaves = add(doorLeafModel(), objects, amount.leaves), panes = add(boxModel, glass, amount.panes);
  for (let i = 0; i < amount.people; i++) people.setColorAt(i, CLOTHES[0]);
  /** Whoever sits in a place keeps their clothes. Colours are only sent again when somebody else is drawn there. */
  const coloursAt = new Int32Array(amount.people).fill(-1), numbers = new WeakMap<Cabin, number>();
  let known = 0;

  return {
    group,
    draw: (cabins, poseOf) => {
      let person = 0, leaf = 0, pane = 0, isRecoloured = false;
      const put = (mesh: InstancedMesh, slot: number): void => { mesh.setMatrixAt(slot, part.premultiply(vehicle)); };
      for (const cabin of cabins) {
        if (cabin.at.x > 1e5) continue;
        poseOf(cabin, vehicle);
        const { shape, seats, open } = cabin, number = numbers.get(cabin) ?? known++;
        numbers.set(cabin, number);
        for (const { x, y, z, wide, high } of shape.doors) {
          const amountOpen = open[z > 0 ? 0 : 1];
          for (const side of [-1, 1]) {
            if (leaf >= amount.leaves) break;
            part.makeScale(wide / 2, high, 1).setPosition(x + side * (wide / 4 + (amountOpen * SLIDE * wide) / 2), y, z + Math.sign(z) * Math.min(1, amountOpen * 5) * OUT_M);
            put(leaves, leaf++);
          }
        }
        for (const { x, y, z, long, high, wide } of shape.panes) {
          if (pane >= amount.panes) break;
          part.makeScale(long, high, wide).setPosition(x, y + high / 2, z);
          put(panes, pane++);
        }
        shape.seats.forEach(({ x, z, isStanding, turn }, seat) => {
          if (!seats[seat] || person >= amount.people) return;
          const look = (number * 7 + seat * 13) % 101;
          setPose(part, x, shape.floor + (isStanding ? STANDS_HIGHER_M : 0), z, turn + ((look % 7) - 3) * 0.09, 0.94 + (look % 9) * 0.012);
          if (coloursAt[person] !== look) {
            coloursAt[person] = look;
            people.setColorAt(person, CLOTHES[look % CLOTHES.length]);
            isRecoloured = true;
          }
          put(people, person++);
        });
      }
      for (const [mesh, count] of [[people, person], [leaves, leaf], [panes, pane]] as const) {
        mesh.count = count;
        mesh.visible = count > 0;
        mesh.instanceMatrix.clearUpdateRanges();
        mesh.instanceMatrix.addUpdateRange(0, count * 16);
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (isRecoloured && people.instanceColor) people.instanceColor.needsUpdate = true;
    },
  };
}
