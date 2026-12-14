import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GOLDEN_ANGLE, hash01 } from "./determinism";
import { coastalRocks } from "./coastalRockModel";
import { COVE, shoreDistance, shoreRockiness } from "./coast";
import { terrainHeight } from "./terrain";
import { smoothstep } from "./species/curves";
import { TERRAIN_HALF_EXTENT } from "./sceneBounds";

/**
 * Procedural geometry generators that replace plain primitives with organic,
 * irregular shapes: folded leaf sprays, ribbon banana leaves, spiked fruit,
 * grass blades, and the coastal terrain. All deterministic (seeded hash noise), all generated in
 * code and shared across instances.
 */

const geometryCache = new Map<string, THREE.BufferGeometry>();

const cached = (
  key: string,
  build: () => THREE.BufferGeometry,
): THREE.BufferGeometry => {
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = build();
    geometryCache.set(key, geometry);
  }
  return geometry;
};

/** Hash keyed on a vertex's spatial position so coincident vertices displace identically. */
const positionHash = (seed: number, x: number, y: number, z: number): number =>
  hash01(
    seed +
      Math.round(x * 512) * 0.731 +
      Math.round(y * 512) * 0.527 +
      Math.round(z * 512) * 0.313,
  );

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------

const TERRAIN_SIZE = TERRAIN_HALF_EXTENT * 2;
const TERRAIN_SEGMENTS = 128;

const GROUND_DARK = new THREE.Color("#304f30");
const GROUND_LIGHT = new THREE.Color("#658246");
const GROUND_WARM = new THREE.Color("#90904c");
const SHORE = new THREE.Color("#c6bc99");
const COAST_ROCK = new THREE.Color("#a3987f");

export function createTerrainGeometry(): THREE.BufferGeometry {
  return cached("terrain", () => {
    const geometry = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS,
    );
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    const colors = new Float32Array(positions.count * 3);
    const color = new THREE.Color();

    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      positions.setY(i, terrainHeight(x, z));

      const n = hash01(x * 0.731 + z * 1.317);
      const patch = hash01(
        Math.round(x * 0.22) * 3.1 + Math.round(z * 0.22) * 5.7,
      );
      color.copy(GROUND_DARK).lerp(GROUND_LIGHT, n * 0.5 + patch * 0.5);
      const sunlit = 1 - smoothstep(6, 28, Math.hypot(x - COVE.x, z - COVE.z));
      color.lerp(GROUND_WARM, sunlit * 0.45);

      const shore = 1 - smoothstep(1.2, 3.5, shoreDistance(x, z));
      color.lerp(SHORE, shore);
      color.lerp(COAST_ROCK, shoreRockiness(x, z) * 0.86);

      colors[i * 3] = color.r;
      colors[i * 3 + 1] = color.g;
      colors[i * 3 + 2] = color.b;
    }

    // Bake the soft contact at the buried foot of each rock into its patch of terrain.
    const pitch = TERRAIN_SIZE / TERRAIN_SEGMENTS;
    for (const rock of coastalRocks) {
      const rx = rock.scale[0] * 1.28,
        rz = rock.scale[2] * 1.28;
      const reach = Math.max(rx, rz),
        c = Math.cos(rock.rotation),
        s = Math.sin(rock.rotation);
      const col = (rock.x + TERRAIN_HALF_EXTENT) / pitch;
      const row = (rock.z + TERRAIN_HALF_EXTENT) / pitch;
      for (
        let j = Math.max(0, Math.ceil(row - reach / pitch));
        j <= Math.min(TERRAIN_SEGMENTS, row + reach / pitch);
        j++
      ) {
        for (
          let i = Math.max(0, Math.ceil(col - reach / pitch));
          i <= Math.min(TERRAIN_SEGMENTS, col + reach / pitch);
          i++
        ) {
          const vertex = j * (TERRAIN_SEGMENTS + 1) + i;
          const dx = positions.getX(vertex) - rock.x,
            dz = positions.getZ(vertex) - rock.z;
          const distance = Math.hypot(
            (dx * c - dz * s) / rx,
            (dx * s + dz * c) / rz,
          );
          const light = 0.64 + 0.36 * smoothstep(0.5, 1, distance);
          for (let channel = 0; channel < 3; channel++)
            colors[vertex * 3 + channel] *= light;
        }
      }
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    return geometry;
  });
}

/**
 * Water and terrain share local vertices and diagonals, so their intersection
 * agrees exactly. A few large offshore cells carry the same surface into haze.
 */
export function createCoastalWaterGeometry(): THREE.BufferGeometry {
  return cached("coastalWater", () => {
    const axis = [
      -320,
      -160,
      ...Array.from(
        { length: TERRAIN_SEGMENTS + 1 },
        (_, i) => -TERRAIN_HALF_EXTENT + (i * TERRAIN_SIZE) / TERRAIN_SEGMENTS,
      ),
      160,
      320,
    ];
    const positions: number[] = [],
      depths: number[] = [],
      indices: number[] = [];
    for (const z of axis) {
      for (const x of axis) {
        positions.push(x, COVE.waterLevel, z);
        depths.push(COVE.waterLevel - terrainHeight(x, z));
      }
    }
    const size = axis.length;
    const triangle = (a: number, b: number, c: number) => {
      if (Math.max(depths[a], depths[b], depths[c]) > 0) indices.push(a, b, c);
    };
    for (let row = 0; row < size - 1; row++) {
      for (let column = 0; column < size - 1; column++) {
        const a = row * size + column;
        triangle(a, a + size, a + 1);
        triangle(a + size, a + size + 1, a + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      "waterDepth",
      new THREE.Float32BufferAttribute(depths, 1),
    );
    geometry.setIndex(indices);
    geometry.computeBoundingSphere();
    return geometry;
  });
}

// ---------------------------------------------------------------------------
// Foliage
// ---------------------------------------------------------------------------

/** A folded blade: widths from petiole to tip, unit length along +Z. */
export function createLeafBladeGeometry(
  widths: readonly number[],
  droop = 0.12,
  fold = 0.08,
): THREE.BufferGeometry {
  return cached(`blade:${widths.join(",")}:${droop}:${fold}`, () => {
    const positions: number[] = [];
    const indices: number[] = [];
    for (let row = 0; row < widths.length; row += 1) {
      const t = row / (widths.length - 1);
      const width = widths[row];
      const y = -droop * t * t;
      const curl = width * fold * (t * t - 0.14) * 1.75;
      positions.push(
        -width * 0.5,
        y - fold * width - curl,
        t,
        0,
        y,
        t,
        width * 0.5,
        y - fold * width + curl,
        t,
      );
      if (row === widths.length - 1) continue;
      const a = row * 3;
      if (width > 0) indices.push(a, a + 4, a + 1, a + 1, a + 4, a + 2);
      if (widths[row + 1] > 0)
        indices.push(a, a + 3, a + 4, a + 2, a + 4, a + 5);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  });
}

/** A pear's narrow petiole broadens into a cupped oval with fine marginal teeth. */
export function createPearLeafGeometry(
  widths: readonly number[],
  droop: number,
  fold: number,
) {
  return cached(`pearLeaf:${widths.join(",")}:${droop}:${fold}`, () => {
    const positions: number[] = [];
    const indices: number[] = [];
    const columns = 5;
    for (let row = 0; row < widths.length; row++) {
      const t = row / (widths.length - 1);
      const width = widths[row];
      const twist = 0.12 * t * t;
      for (let col = 0; col < columns; col++) {
        const side = col / 2 - 1;
        const x = width * side * 0.5;
        const y =
          0.045 * Math.sin(t * Math.PI) -
          droop * t * t -
          fold * width * side * side +
          x * twist;
        positions.push(x + 0.033 * t * t, y, t);
      }
      if (row === 0) continue;
      const first = (row - 1) * columns;
      for (let col = 0; col < columns - 1; col++) {
        const i = first + col;
        indices.push(i, i + columns, i + 1);
        if (width > 0) indices.push(i + 1, i + columns, i + columns + 1);
      }
    }
    // Narrow teeth point toward the tip. The smooth blade supplies their base.
    for (let row = 3; row < widths.length - 2; row++) {
      for (const side of [-1, 1]) {
        const a = row * columns + (side < 0 ? 0 : columns - 1);
        const b = a + columns;
        const middle = positions.length / 3;
        for (const fraction of [0.39, 0.5, 0.89]) {
          const tooth = fraction === 0.5 ? 0 : 0.014;
          for (let k = 0; k < 3; k++) {
            positions.push(
              THREE.MathUtils.lerp(
                positions[a * 3 + k],
                positions[b * 3 + k],
                fraction,
              ) + (k === 0 ? side * tooth : 0),
            );
          }
        }
        if (side < 0)
          indices.push(a, middle, middle + 1, middle + 1, middle + 2, b);
        else indices.push(a, middle + 1, middle, middle + 1, b, middle + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  });
}

/** A porous crown lobe made of folded blades, merged once and then instanced. */
export function createLeafSprayGeometry(
  seed: number,
  detail = 1,
): THREE.BufferGeometry {
  return cached(`leafSpray:${seed}:${detail}`, () => {
    const blade = createLeafBladeGeometry([0, 1, 0.65, 0]);
    const parts: THREE.BufferGeometry[] = [];
    const pose = new THREE.Object3D();
    for (
      let index = 0;
      index < Math.max(1, Math.round(16 * detail));
      index += 1
    ) {
      const angle = index * GOLDEN_ANGLE + seed;
      const radius = Math.sqrt(hash01(seed + index + 0.7)) * 0.8;
      const height = (hash01(seed + index * 3.1) - 0.5) * 1.25;
      pose.position.set(
        Math.cos(angle) * radius,
        height,
        Math.sin(angle) * radius,
      );
      pose.rotation.set(
        (hash01(seed + index + 7) - 0.5) * 1.6,
        -angle,
        (hash01(seed + index + 11) - 0.5) * 0.8,
      );
      const size = 0.7 + hash01(seed + index + 17) * 0.4;
      pose.scale.set(size * 0.85, size, size);
      pose.updateMatrix();
      const leaf = blade.clone().applyMatrix4(pose.matrix);
      const colors = new Float32Array(leaf.attributes.position.count * 3);
      // Occlusion within the lobe stays baked into its vertices at every tier.
      const shade =
        0.58 + (height + 0.625) * 0.24 + hash01(seed + index + 23) * 0.12;
      colors.fill(shade);
      leaf.setAttribute("color", new THREE.BufferAttribute(colors, 3));
      parts.push(leaf);
    }
    const geometry = mergeGeometries(parts, false)!;
    parts.forEach((part) => part.dispose());
    return geometry;
  });
}

// ---------------------------------------------------------------------------
// Fruit
// ---------------------------------------------------------------------------

/**
 * Five lobes meet at recessed sutures. Each triangular patch of rind carries a thorn.
 */
export function createDurianGeometry(
  seed: number,
  fine = false,
): THREE.BufferGeometry {
  return cached(`durian:${seed}:${fine}`, () => {
    const body = new THREE.IcosahedronGeometry(1, fine ? 7 : 2);
    const source = body.attributes.position;
    const positions: number[] = [];
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const tip = new THREE.Vector3();
    const colors: number[] = [];
    // Five shallow sutures divide the husk. Shared base vertices follow the
    // same surface even where adjacent thorns lean in different directions.
    const husk = (point: THREE.Vector3) => {
      const y = point.y;
      const angle = Math.atan2(point.z, point.x);
      const seam = Math.cos(5 * angle + 0.42 * y + seed);
      const width =
        (1 - 0.13 * y + 0.038 * Math.sin(2 * angle + y * 2 + seed)) *
        (1 + (0.042 * seam - 0.03 * Math.max(0, -seam) ** 8) * (1 - y * y));
      point.set(
        point.x * width + 0.068 * y * y,
        y * 1.25,
        point.z * width * 0.89,
      );
    };
    for (let i = 0; i < source.count; i += 3) {
      a.fromBufferAttribute(source, i);
      b.fromBufferAttribute(source, i + 1);
      c.fromBufferAttribute(source, i + 2);
      if (fine) {
        for (const point of [a, b, c]) {
          const jitter = positionHash(seed, point.x, point.y, point.z) - 0.5;
          const x = point.x;
          point.x += point.z * 0.07 * jitter;
          point.z -= x * 0.07 * jitter;
          point.y += 0.046 * jitter;
          point.normalize();
        }
      }
      tip.copy(a).add(b).add(c).normalize();
      const latitude = tip.y;
      const angle = Math.atan2(tip.z, tip.x);
      const seam =
        Math.max(0, -Math.cos(5 * angle + latitude * 0.42 + seed)) ** 6;
      const cluster = 0.5 + 0.5 * Math.sin(3 * angle + 5 * latitude + seed);
      const grain = positionHash(seed, tip.x, tip.y, tip.z);
      const spike =
        (0.045 + (1 - latitude * latitude) * 0.072 + grain * 0.047) *
        (fine ? (0.83 + 0.39 * cluster) * (1 - 0.73 * seam) : 1);
      husk(tip);
      tip.multiplyScalar(1 + spike);
      tip.x -= Math.sin(angle) * spike * (cluster - 0.5) * 0.9;
      tip.z += Math.cos(angle) * spike * (cluster - 0.5) * 0.9;
      tip.y -= spike * (0.52 - 0.27 * latitude);
      const root = 0.75 + 0.11 * grain - 0.22 * seam;
      for (let face = 0; face < 3; face++) {
        colors.push(
          root,
          root + 0.04,
          root * 0.83,
          root,
          root + 0.04,
          root * 0.83,
          1,
          0.89 + 0.08 * grain,
          0.67 + 0.18 * grain,
        );
      }
      husk(a);
      husk(b);
      husk(c);
      positions.push(a.x, a.y, a.z, b.x, b.y, b.z, tip.x, tip.y, tip.z);
      positions.push(b.x, b.y, b.z, c.x, c.y, c.z, tip.x, tip.y, tip.z);
      positions.push(c.x, c.y, c.z, a.x, a.y, a.z, tip.x, tip.y, tip.z);
    }
    body.dispose();
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.Uint8BufferAttribute(
        colors.map((value) => Math.round(255 * value)),
        3,
        true,
      ),
    );
    geometry.scale(0.92, 1.05, 0.92);
    geometry.computeVertexNormals();
    return geometry;
  });
}

// ---------------------------------------------------------------------------
// Banana leaf
// ---------------------------------------------------------------------------

/**
 * Arched banana-leaf ribbon: a tapering strip with a raised midrib, a droop
 * curve, and irregular edge notches (the wind-split look). Unit length along
 * +Z, origin at the petiole.
 */
export function createBananaLeafGeometry(
  seed: number,
  form: { droop: number; fold: number; width: number },
): THREE.BufferGeometry {
  return cached(
    `bananaLeaf:${seed}:${form.droop}:${form.fold}:${form.width}`,
    () => {
      const bands = 6;
      const rowsPerBand = 3;
      const columns = 5;
      const positions: number[] = [],
        normals: number[] = [],
        strips: number[] = [],
        indices: number[] = [];
      // Adjacent bands meet exactly on a fresh leaf. Separate edges let an
      // older blade open along its lateral veins while staying joined at the rib.
      for (const side of [-1, 1]) {
        for (let band = 0; band < bands; band++) {
          const startSeam = hash01(seed + band * 7 + side);
          const endSeam = hash01(seed + (band + 1) * 7 + side);
          for (let row = 0; row <= rowsPerBand; row++) {
            const along = row / rowsPerBand;
            const t = (band + along) / bands;
            const blade = Math.max(0, (t - 0.12) / 0.88);
            const width =
              0.005 + form.width * 0.56 * Math.sin(blade * Math.PI) ** 0.72;
            const arch = -form.droop * 0.54 * t ** 2.6;
            for (let col = 0; col < columns; col++) {
              const edge = col / (columns - 1);
              const rib = (1 - edge) ** 6;
              positions.push(
                side * edge * width,
                arch - form.fold * blade * edge ** 2 + rib * width * 0.1,
                t + edge * width * 0.24,
              );
              const slope =
                col === 0
                  ? 0
                  : ((form.fold * blade * 2 * edge) / width +
                      0.6 * (1 - edge) ** 5) *
                    side;
              const pitch = form.droop * 1.404 * t ** 1.6;
              const inv = 1 / Math.hypot(slope, 1, pitch);
              normals.push(slope * inv, inv, pitch * inv);
              strips.push(
                startSeam,
                endSeam,
                edge *
                  edge *
                  smoothstep(0.15, 0.4, t) *
                  smoothstep(0, 0.1, 1 - t),
                along,
              );
              if (row === rowsPerBand || col === columns - 1) continue;
              const i = positions.length / 3 - 1;
              if (side > 0)
                indices.push(
                  i,
                  i + columns,
                  i + 1,
                  i + 1,
                  i + columns,
                  i + columns + 1,
                );
              else
                indices.push(
                  i,
                  i + 1,
                  i + columns,
                  i + 1,
                  i + columns + 1,
                  i + columns,
                );
            }
          }
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute(
        "position",
        new THREE.Float32BufferAttribute(positions, 3),
      );
      geometry.setAttribute(
        "normal",
        new THREE.Float32BufferAttribute(normals, 3),
      );
      geometry.setAttribute(
        "bladeStrip",
        new THREE.Float32BufferAttribute(strips, 4),
      );
      geometry.setIndex(indices);
      return geometry;
    },
  );
}

// ---------------------------------------------------------------------------
// Grass blade
// ---------------------------------------------------------------------------

/** A folded tuft shares one root and one instance transform. */
export function createGrassBladeGeometry(): THREE.BufferGeometry {
  return cached("grassBlade", () => {
    const geometry = new THREE.BufferGeometry();
    const positions = [
      -0.028, 0, 0, 0, 0, -0.012, 0.028, 0, 0, -0.021, 0.48, 0.09, 0, 0.49,
      0.075, 0.021, 0.48, 0.09, 0.015, 0.78, 0.34,
    ];
    geometry.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(positions, 3),
    );
    geometry.setAttribute(
      "color",
      new THREE.Float32BufferAttribute(
        [
          0.55, 0.59, 0.45, 0.6, 0.64, 0.5, 0.55, 0.59, 0.45, 0.95, 1, 0.85, 1,
          1, 0.92, 0.83, 0.91, 0.75, 1, 1, 0.89,
        ],
        3,
      ),
    );
    geometry.setIndex([0, 3, 1, 1, 3, 4, 1, 4, 2, 2, 4, 5, 3, 6, 4, 4, 6, 5]);
    geometry.computeVertexNormals();
    const blades = [0, 1, 2, 3, 4].map((index) => {
      const blade = geometry.clone();
      blade.scale(
        1,
        0.72 + hash01(index + 2) * 0.45,
        0.8 + hash01(index + 6) * 0.65,
      );
      blade.translate(0, 0, index * 0.016);
      blade.rotateY(index * GOLDEN_ANGLE);
      return blade;
    });
    const tuft = mergeGeometries(blades, false)!;
    blades.forEach((blade) => blade.dispose());
    geometry.dispose();
    return tuft;
  });
}
