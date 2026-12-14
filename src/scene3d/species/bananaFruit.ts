import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export function bananaBunch(fine: boolean) {
  // One fruit curves out from its cushion, then turns upward. The same
  // tapered section runs along the whole curve, including the blossom tip.
  const profile = [
    [0, 0],
    [0.02, 0.05],
    [0.041, 0.18],
    [0.057, 0.38],
    [0.061, 0.57],
    [0.054, 0.75],
    [0.036, 0.9],
    [0.014, 0.96],
    [0.008, 0.99],
    [0, 1],
  ];
  const sections = profile.map(([r, t]) => new THREE.Vector2(r, t));
  const finger = new THREE.LatheGeometry(sections, fine ? 16 : 8);
  const p = finger.attributes.position;
  const blossomTip = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const t = p.getY(i),
      a = t * Math.PI * 0.56;
    blossomTip[i] = -THREE.MathUtils.smoothstep(t, 0.944, 0.985);
    const dx = 0.48 * Math.cos(a),
      dy = -0.085 * Math.PI * Math.cos(Math.PI * t) + 0.3 * t;
    const length = Math.hypot(dx, dy);
    const x = p.getX(i) * 0.77,
      z = p.getZ(i) * 0.77;
    p.setXYZ(
      i,
      0.025 + (0.48 / (Math.PI * 0.56)) * Math.sin(a) + (x * dy) / length,
      -0.085 * Math.sin(t * Math.PI) + 0.15 * t * t - (x * dx) / length,
      z * 0.83,
    );
  }
  finger.setAttribute("part", new THREE.BufferAttribute(blossomTip, 1));
  finger.computeVertexNormals();

  const parts: THREE.BufferGeometry[] = [];
  const append = (geometry: THREE.BufferGeometry, part?: number) => {
    if (part !== undefined)
      geometry.setAttribute(
        "part",
        new THREE.Float32BufferAttribute(
          new Float32Array(geometry.attributes.position.count).fill(part),
          1,
        ),
      );
    parts.push(geometry);
  };
  append(
    new THREE.CylinderGeometry(0.035, 0.023, 0.79, 10).translate(0, -0.395, 0),
    2,
  );
  for (let hand = 0; hand < 4; hand++) {
    const y = -0.15 - 0.154 * hand;
    for (let j = 0; j < 8; j++) {
      const angle = (j * Math.PI) / 4 + 0.41 * hand;
      const length = 1.12 - 0.085 * hand + 0.06 * Math.sin(5 * angle);
      append(
        finger
          .clone()
          .scale(length, length, length)
          .rotateZ(0.12 * Math.cos(3 * angle))
          .rotateY(angle)
          .translate(0, y + 0.016 * Math.sin(2 * angle), 0),
      );
    }
  }
  finger.dispose();
  const bell = new THREE.LatheGeometry(
    [
      [0, -0.99],
      [0.036, -0.94],
      [0.08, -0.86],
      [0.09, -0.81],
      [0.046, -0.76],
      [0, -0.745],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    12,
  );
  append(bell, 1);
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
