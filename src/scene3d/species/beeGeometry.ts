import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The stingless worker faces +Z. Both tiers share its joints and proportions.
function beeBody(fine: boolean) {
  const parts: THREE.BufferGeometry[] = [];
  const paint = (geometry: THREE.BufferGeometry, tone: string) => {
    const color = new THREE.Color(tone);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) color.toArray(colors, i);
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(geometry);
  };
  const ellipsoid = (
    x: number,
    y: number,
    z: number,
    rx: number,
    ry: number,
    rz: number,
    color: string,
  ) => {
    const shape = new THREE.SphereGeometry(1, fine ? 14 : 8, fine ? 9 : 5);
    shape.scale(rx, ry, rz).translate(x, y, z);
    paint(shape, color);
    return shape;
  };
  const rings = [
    [0, -0.37, "#34251c"],
    [0.066, -0.325, "#79512a"],
    [0.094, -0.288, "#bb8a4e"],
    [0.104, -0.263, "#493322"],
    [0.111, -0.244, "#855732"],
    [0.123, -0.21, "#be9052"],
    [0.121, -0.185, "#553a23"],
    [0.124, -0.162, "#95622d"],
    [0.119, -0.139, "#bd9459"],
    [0.101, -0.111, "#70502d"],
    [0.068, -0.085, "#3c2e21"],
    [0.035, -0.06, "#30261e"],
  ] as const;
  const abdomen = new THREE.LatheGeometry(
    rings.map(([r, z]) => new THREE.Vector2(r, z)),
    fine ? 18 : 10,
  );
  abdomen.rotateX(Math.PI / 2).scale(1, 0.84, 1);
  const colors = new Float32Array(abdomen.attributes.position.count * 3);
  const pigments = rings.map((r) => new THREE.Color(r[2]));
  for (let i = 0; i < colors.length / 3; i++)
    pigments[i % rings.length].toArray(colors, 3 * i);
  abdomen.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  parts.push(abdomen);
  const thorax = ellipsoid(0, 0.015, 0.005, 0.135, 0.123, 0.142, "#a47540");
  const pile = thorax.attributes.color;
  const shadow = new THREE.Color("#68472e"),
    nap = new THREE.Color("#c9a370"),
    tone = new THREE.Color();
  for (let i = 0; i < pile.count; i++) {
    const n = thorax.attributes.normal;
    const gold = THREE.MathUtils.clamp(
      0.42 +
        0.34 * n.getY(i) -
        0.28 * n.getZ(i) +
        0.12 * Math.sin(13 * n.getX(i) + 17 * n.getZ(i)),
      0,
      1,
    );
    tone.copy(shadow).lerp(nap, gold);
    pile.setXYZ(i, tone.r, tone.g, tone.b);
  }
  ellipsoid(0, 0.017, 0.15, 0.112, 0.101, 0.085, "#443123");
  for (const side of [-1, 1]) {
    ellipsoid(side * 0.087, 0.044, 0.168, 0.034, 0.057, 0.048, "#312b28");
    if (!fine) continue;
    ellipsoid(side * 0.11, 0.07, 0.186, 0.006, 0.012, 0.009, "#887d68");
    const limb = (points: number[][], radius: number, tone: string) => {
      const path = new THREE.CatmullRomCurve3(
        points.map(([x, y, z]) => new THREE.Vector3(side * x, y, z)),
      );
      paint(new THREE.TubeGeometry(path, 6, radius, 5, false), tone);
    };
    limb(
      [
        [0.042, 0.075, 0.196],
        [0.064, 0.139, 0.218],
        [0.1, 0.154, 0.262],
      ],
      0.008,
      "#483320",
    );
    for (let leg = 0; leg < 3; leg++) {
      const z = 0.095 - leg * 0.082;
      limb(
        [
          [0.085, -0.025, z],
          [0.123, -0.085, z - 0.007],
          [0.142, -0.106, z - 0.044],
          [0.175, -0.114, z - 0.077],
        ],
        leg === 2 ? 0.011 : 0.007,
        "#503a25",
      );
    }
    ellipsoid(side * 0.142, -0.101, -0.108, 0.018, 0.024, 0.029, "#b08445");
  }
  const body = mergeGeometries(parts)!;
  parts.forEach((part) => part.dispose());
  return body;
}

export const workerBody = beeBody(false);
let closeBody: THREE.BufferGeometry | undefined;
export function closeWorkerBody() {
  return (closeBody ??= beeBody(true));
}

// Forewing and hindwing share a hinge. The darker leading edge and crossveins
// are vertex colours on the membrane, so the colony still needs one wing draw.
export function beeWing() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  const tone = new THREE.Color();
  const vertex = (x: number, z: number, y: number, color: string) => {
    positions.push(x, y, z);
    tone.set(color).toArray(colors, colors.length);
    return positions.length / 3 - 1;
  };
  for (const hind of [true, false]) {
    const length = hind ? 0.235 : 0.36,
      width = hind ? 0.072 : 0.116;
    const first = positions.length / 3;
    for (let row = 0; row <= 8; row++) {
      const t = row / 8;
      const half = width * Math.pow(Math.sin(Math.PI * t), 0.72);
      const mid = -(hind ? 0.19 : 0.079) * t - (hind ? 0.043 : 0);
      const camber = 0.026 * Math.sin(Math.PI * t);
      for (const chord of [-1, -0.32, 0.72, 1])
        vertex(
          length * t,
          mid + half * chord,
          camber * (1 - chord * chord),
          chord === 1 ? "#958776" : "#e3e6d7",
        );
      if (row === 0) continue;
      for (let col = 0; col < 3; col++) {
        const a = first + (row - 1) * 4 + col;
        indices.push(a, a + 1, a + 4, a + 1, a + 5, a + 4);
      }
    }
    // Narrow vein ribbons share the membrane material and follow its camber.
    for (const [start, end, offset] of [
      [0.1, 0.83, 0.34],
      [0.35, 0.64, -0.58],
      [0.58, 0.82, -0.31],
    ]) {
      const a = positions.length / 3;
      for (const t of [start, (start + end) / 2, end]) {
        const chord = (offset * (t - start)) / (end - start);
        const mid = -(hind ? 0.19 : 0.079) * t - (hind ? 0.043 : 0);
        const z = mid + width * Math.sin(Math.PI * t) ** 0.72 * chord;
        const y = 0.026 * Math.sin(Math.PI * t) * (1 - chord * chord) + 0.0006;
        vertex(length * t, z - 0.0018, y, "#8a7969");
        vertex(length * t, z + 0.0018, y, "#8a7969");
      }
      indices.push(
        a,
        a + 1,
        a + 2,
        a + 1,
        a + 3,
        a + 2,
        a + 2,
        a + 3,
        a + 4,
        a + 3,
        a + 5,
        a + 4,
      );
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
