import * as THREE from "three";
import type { ElementId } from "../integration/math";
import { ELEMENT_COLORS } from "./elementalAppearance";

/** Filled offers, open receivers, and a soft interior share one transparent draw. */
export function createExchangeMarks(capacity: number) {
  const geometry = new THREE.PlaneGeometry(2, 2);
  const strengths = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity),
    1,
  ).setUsage(THREE.DynamicDrawUsage);
  const fills = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity),
    1,
  ).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("strength", strengths);
  geometry.setAttribute("receiving", fills);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute float strength;
      attribute float receiving;
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vStrength;
      varying float vReceiving;
      void main() {
        vUv = uv * 2.0 - 1.0;
        vColor = instanceColor;
        vStrength = strength;
        vReceiving = receiving;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vColor;
      varying float vStrength;
      varying float vReceiving;
      void main() {
        float radius = length(vUv);
        float filled = 1.0 - smoothstep(0.1, 0.95, radius);
        float rim = smoothstep(0.42, 0.69, radius) * (1.0 - smoothstep(0.69, 0.94, radius));
        float alpha = vStrength * (vReceiving < 0.0 ? filled : rim * 0.75 + filled * vReceiving * 0.32);
        if (alpha < 0.003) discard;
        gl_FragColor = vec4(vColor, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, capacity);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(
    new Float32Array(capacity * 3),
    3,
  ).setUsage(THREE.DynamicDrawUsage);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.raycast = () => {};
  mesh.renderOrder = 3;
  const pose = new THREE.Object3D();
  const ground = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -Math.PI / 2,
  );
  let cursor = 0;
  return {
    mesh,
    begin() {
      cursor = 0;
    },
    write(
      element: ElementId,
      x: number,
      y: number,
      z: number,
      radius: number,
      strength: number,
      receiving = -1,
      facing?: THREE.Quaternion,
    ) {
      if (strength <= 0.003 || radius <= 0 || cursor === capacity) return;
      pose.position.set(x, y, z);
      pose.quaternion.copy(facing ?? ground);
      pose.scale.setScalar(radius);
      pose.updateMatrix();
      mesh.setMatrixAt(cursor, pose.matrix);
      mesh.setColorAt(cursor, ELEMENT_COLORS[element]);
      strengths.setX(cursor, strength);
      fills.setX(cursor, receiving);
      cursor++;
    },
    end() {
      mesh.count = cursor;
      mesh.visible = cursor > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.instanceColor!.needsUpdate = true;
      strengths.needsUpdate = true;
      fills.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
    },
  };
}
