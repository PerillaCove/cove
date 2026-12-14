import * as THREE from "three";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";
import { COVE } from "./coast";

export interface ReflectionBudget {
  width: number;
  height: number;
  intervalMs: number;
}

const defaultBudget = { width: 384, height: 256, intervalMs: 100 };

/** Capture the sheltered water from below its plane, reusing Three's clipped mirror camera. */
export function createShoreReflection(
  water: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>,
  budget: ReflectionBudget = defaultBudget,
) {
  const mirror = new Reflector(water.geometry, {
    textureWidth: budget.width,
    textureHeight: budget.height,
    multisample: 0,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.y = COVE.waterLevel;
  mirror.updateMatrixWorld();
  const target = mirror.getRenderTarget();
  const textureMatrix = (mirror.material as THREE.ShaderMaterial).uniforms
    .textureMatrix.value as THREE.Matrix4;
  const inverse = mirror.matrixWorld.clone().invert();
  const uniforms = water.material.uniforms;
  const projection = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const basin = new THREE.Box3(
    new THREE.Vector3(
      COVE.x - COVE.radiusX,
      COVE.waterLevel - 0.1,
      COVE.z - COVE.radiusZ,
    ),
    new THREE.Vector3(
      COVE.x + COVE.radiusX,
      COVE.waterLevel + 0.1,
      COVE.z + COVE.radiusZ,
    ),
  );
  let nextCapture = 0;
  water.onBeforeRender = (
    renderer,
    scene,
    camera,
    geometry,
    material,
    group,
  ) => {
    const now = performance.now();
    if (
      now < nextCapture ||
      renderer.getRenderTarget() ||
      camera.position.y <= COVE.waterLevel
    )
      return;
    frustum.setFromProjectionMatrix(
      projection.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      ),
    );
    if (!frustum.intersectsBox(basin)) return;
    nextCapture = now + budget.intervalMs;
    if (
      !uniforms.uShoreReady.value &&
      (!renderer.capabilities.isWebGL2 ||
        !renderer.extensions.has("EXT_color_buffer_float"))
    ) {
      target.texture.type = THREE.UnsignedByteType;
    }
    water.visible = false;
    try {
      mirror.onBeforeRender(renderer, scene, camera, geometry, material, group);
      uniforms.uShoreProjection.value.multiplyMatrices(textureMatrix, inverse);
      uniforms.uShoreMap.value = target.texture;
      uniforms.uShoreReady.value = 1;
    } finally {
      water.visible = true;
    }
  };
  return () => {
    water.onBeforeRender = () => {};
    uniforms.uShoreReady.value = 0;
    uniforms.uShoreMap.value = null;
    mirror.dispose();
  };
}
