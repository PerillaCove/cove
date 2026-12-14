import { BufferGeometry, Float32BufferAttribute } from "three";
import { toCreasedNormals } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { RockForm } from "./coastalRockModel";
import rings from "./shore-stone-rings.json";

const cache = new Map<RockForm, BufferGeometry>();

/** The authored stone before beveling, sampled around the same bedding planes. */
export function coastalRockGeometry(form: RockForm) {
  const existing = cache.get(form);
  if (existing) return existing;

  const { sides } = rings;
  const positions = rings.forms[form].map((mm) => mm / 1000);
  const top = positions.length / 3 - sides;
  const indices: number[] = [];
  for (let row = 0; row < top; row += sides) {
    for (let i = 0; i < sides; i++) {
      const a = row + i;
      const b = row + ((i + 1) % sides);
      indices.push(a, b, b + sides, a, b + sides, a + sides);
    }
  }
  for (let i = 1; i < sides - 1; i++) {
    indices.push(0, i + 1, i);
  }
  // The weathered top is non-planar. Center the cap on the whole rim so a
  // single high corner cannot crease the entire stone as the bevels arrive.
  const cap = positions.length / 3;
  for (let axis = 0; axis < 3; axis++) {
    let sum = 0;
    for (let i = 0; i < sides; i++) sum += positions[(top + i) * 3 + axis];
    positions.push(sum / sides);
  }
  for (let i = 0; i < sides; i++) {
    indices.push(cap, top + i, top + ((i + 1) % sides));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  // Keep broken arrises distinct on the un-beveled model of the cliff.
  const stone =
    form === "spur" ? toCreasedNormals(geometry, Math.PI / 6) : geometry;
  if (stone === geometry) stone.computeVertexNormals();
  stone.computeBoundingBox();
  stone.computeBoundingSphere();
  cache.set(form, stone);
  return stone;
}
