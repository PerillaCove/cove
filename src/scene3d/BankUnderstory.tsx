import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { COVE, innerShorePoint, shoreDistance } from "./coast";
import { rockCoverAt } from "./coastalRockModel";
import { GOLDEN_ANGLE, hash01 } from "./determinism";
import { terrainHeight } from "./terrain";
import { createLeafBladeGeometry } from "./organicGeometry";
import { bankTrees } from "./woodedBanks";
import { hasSceneRenderKind } from "./species/capabilities";
import { SCENE_PLACEMENTS } from "./layout";
import { gardenCoverAt } from "./gardenModel";

/** Folded pinnae follow an arched rachis. One mesh holds an entire fern rosette. */
function fernGeometry() {
  const positions: number[] = [],
    colors: number[] = [],
    indices: number[] = [];
  for (let frond = 0; frond < 9; frond++) {
    const bearing = frond * GOLDEN_ANGLE;
    const reach = 0.44 + 0.46 * hash01(frond + 8.4);
    const vertex = (t: number, side: number, lift: number, shade: number) => {
      const radius = reach * t;
      positions.push(
        radius * Math.cos(bearing) - side * Math.sin(bearing),
        reach * (1.65 * t - 1.38 * t * t) + lift,
        radius * Math.sin(bearing) + side * Math.cos(bearing),
      );
      colors.push(shade * 0.77, shade, shade * 0.6);
      return positions.length / 3 - 1;
    };
    let base = vertex(0, -0.009, 0, 0.48);
    vertex(0, 0.009, 0, 0.48);
    for (let pair = 1; pair <= 13; pair++) {
      const t = pair / 14,
        shade = 0.46 + t * 0.52;
      const rib = vertex(t, -0.007 * (1 - t), 0, shade);
      vertex(t, 0.007 * (1 - t), 0, shade);
      indices.push(base, rib, base + 1, rib, rib + 1, base + 1);
      base = rib;
      for (const side of [-1, 1]) {
        const length = reach * (0.02 + 0.16 * Math.sin(Math.PI * t)) * side;
        const heel = vertex(t - 0.042, 0, 0, shade * 0.72);
        const ridge = vertex(t, length * 0.54, 0.014, shade);
        const tip = vertex(t + 0.076, length, -0.015, shade * 1.12);
        const edge = vertex(t + 0.038, length * 0.38, -0.006, shade * 0.85);
        indices.push(heel, ridge, edge, ridge, tip, edge);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function BankUnderstory() {
  const litter = useRef<THREE.InstancedMesh>(null);
  const ferns = useRef<THREE.InstancedMesh>(null);
  const pebbles = useRef<THREE.InstancedMesh>(null);
  const fern = useMemo(fernGeometry, []);
  useEffect(() => () => fern.dispose(), [fern]);
  useLayoutEffect(() => {
    const leaves = litter.current!;
    const foliage = ferns.current!,
      gravel = pebbles.current!;
    const pose = new THREE.Object3D(),
      tint = new THREE.Color();
    let planted = 0;
    for (let i = 0; i < 280; i++) {
      // Pockets leave clearings and the authored flowering patches exposed.
      const tree = bankTrees[Math.floor(i / 7)];
      const [cx, cz] =
        i % 2 === 0 && tree
          ? [tree.x, tree.z]
          : innerShorePoint(
              (Math.floor(i / 7) + 0.4) * GOLDEN_ANGLE,
              2.5 + 5 * hash01(Math.floor(i / 7) + 17),
            );
      const x = cx + (hash01(i + 2) - 0.5) * 3.2,
        z = cz + (hash01(i + 3) - 0.5) * 3.2;
      if (
        shoreDistance(x, z) < 1.6 ||
        rockCoverAt(x, z) ||
        gardenCoverAt(x, z) > 0.35
      )
        continue;
      const slope = Math.hypot(
        terrainHeight(x + 0.5, z) - terrainHeight(x - 0.5, z),
        terrainHeight(x, z + 0.5) - terrainHeight(x, z - 0.5),
      );
      if (slope > 0.92) continue;
      const scale = (0.56 + hash01(i + 11) * 1.12) / (1 + slope * 0.6);
      pose.position.set(x, terrainHeight(x, z) - 0.025, z);
      pose.scale.setScalar(scale);
      pose.rotation.set(0, i * GOLDEN_ANGLE, 0);
      pose.updateMatrix();
      foliage.setMatrixAt(planted, pose.matrix);
      tint.setHSL(0.22 + hash01(i) * 0.055, 0.32, 0.13 + hash01(i + 7) * 0.1);
      foliage.setColorAt(planted++, tint);
    }
    foliage.count = planted;
    for (let i = 0; i < gravel.instanceMatrix.count; i++) {
      // Uneven shingle bars straddle the same waterline as the wet sand.
      const patch = Math.floor(i / 22);
      const east = patch % 2 === 0;
      const drift = hash01(patch + 21);
      const angle =
        (east
          ? -1.04 + 1.12 * hash01(patch + 16)
          : 0.1 + ((patch * GOLDEN_ANGLE) % 3.05)) +
        (hash01(i + 4) - 0.5) * (east ? 0.23 : 0.14);
      const inset =
        (drift - 0.4) * (east ? 6.8 : 2.3) +
        (hash01(i + 9) - 0.5) * (east ? 2.2 : 0.8);
      const [x, z] = innerShorePoint(angle, inset);
      const y = terrainHeight(x, z);
      const size = east
        ? 0.066 + (0.23 + 0.19 * drift) * hash01(i + 0.5) ** 2
        : 0.025 + 0.12 * hash01(i + 0.5) ** 3;
      pose.position.set(x, y + size * 0.12, z);
      pose.rotation.set(0.12, i * GOLDEN_ANGLE, 0.18);
      pose.scale.set(size * 1.45, size * 0.55, size);
      pose.updateMatrix();
      gravel.setMatrixAt(i, pose.matrix);
      tint.setHSL(
        0.09 + 0.035 * hash01(i + 8),
        east ? 0.1 + 0.09 * drift : 0.12,
        (y < COVE.waterLevel + 0.1 ? 0.12 : 0.23) + hash01(i + 5) * 0.12,
      );
      gravel.setColorAt(i, tint);
    }
    // Dry leaves collect beside trunks and in fern pockets, clear of the strand.
    const centres = [
      ...bankTrees.map(({ x, z }) => [x, z]),
      ...SCENE_PLACEMENTS.filter((p) =>
        hasSceneRenderKind(p.species, "tree"),
      ).map((p) => [p.position[0], p.position[2]]),
    ];
    let count = 0;
    const up = new THREE.Vector3(0, 1, 0),
      normal = new THREE.Vector3();
    for (let i = 0; i < leaves.instanceMatrix.count; i++) {
      const [cx, cz] = centres[i % centres.length];
      const bearing = i * GOLDEN_ANGLE;
      const r = 0.38 + hash01(i + 1.2) * 2.6;
      const x = cx + r * Math.sin(bearing),
        z = cz + r * Math.cos(bearing);
      if (shoreDistance(x, z) < 1.3 || rockCoverAt(x, z)) continue;
      const y = terrainHeight(x, z);
      normal
        .set(y - terrainHeight(x + 0.1, z), 0.1, y - terrainHeight(x, z + 0.1))
        .normalize();
      if (normal.y < 0.86) continue;
      pose.position.set(x, y + 0.024, z);
      pose.quaternion.setFromUnitVectors(up, normal);
      pose.rotateY(hash01(i + 7.8) * Math.PI * 2);
      const size = 0.12 + 0.19 * hash01(i + 2.1);
      pose.scale.set(size * 0.52, size, size);
      pose.updateMatrix();
      leaves.setMatrixAt(count, pose.matrix);
      tint.setHSL(
        0.055 + 0.08 * hash01(i + 5),
        0.48,
        0.16 + 0.19 * hash01(i + 8),
      );
      leaves.setColorAt(count++, tint);
    }
    leaves.count = count;
    for (const mesh of [foliage, gravel, leaves]) {
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
    return () => {
      foliage.dispose();
      gravel.dispose();
      leaves.dispose();
    };
  }, []);
  return (
    <>
      <instancedMesh
        ref={litter}
        args={[
          createLeafBladeGeometry([0, 0.8, 1, 0.54, 0], -0.05, 0.05),
          undefined,
          960,
        ]}
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial side={THREE.DoubleSide} roughness={0.86} />
      </instancedMesh>
      <instancedMesh
        ref={ferns}
        args={[fern, undefined, 280]}
        receiveShadow
        raycast={() => null}
      >
        <meshStandardMaterial
          side={THREE.DoubleSide}
          vertexColors
          roughness={0.67}
        />
      </instancedMesh>
      <instancedMesh
        ref={pebbles}
        args={[undefined, undefined, 660]}
        receiveShadow
        raycast={() => null}
      >
        <icosahedronGeometry args={[1, 1]} />
        <meshStandardMaterial roughness={0.64} />
      </instancedMesh>
    </>
  );
}
