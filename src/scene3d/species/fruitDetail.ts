import {
  Matrix4,
  Vector3,
  type BufferGeometry,
  type InstancedMesh,
} from "three";
import { showDetail, visibleDiameter } from "../screenDetail";

/** The crop keeps its authoritative slots and transforms when its shared mesh changes. */
export function refineVisibleFruit(
  fruit: InstancedMesh,
  load: () => BufferGeometry | Promise<BufferGeometry>,
  now = () => performance.now(),
) {
  const base = fruit.geometry;
  const instance = new Matrix4(),
    center = new Vector3();
  let fine: BufferGeometry | undefined;
  let nextCheck = 0,
    near = false,
    pending = false,
    retryAt = 0;
  const previous = fruit.onAfterRender;
  fruit.onAfterRender = function (
    renderer,
    scene,
    camera,
    geometry,
    material,
    group,
  ) {
    previous.call(this, renderer, scene, camera, geometry, material, group);
    if (renderer.getRenderTarget() || now() < nextCheck) return;
    nextCheck = now() + 100;
    let pixels = 0;
    for (let i = 0; i < fruit.count; i++) {
      fruit.getMatrixAt(i, instance);
      instance.premultiply(fruit.matrixWorld);
      center.set(0, -0.5, 0).applyMatrix4(instance);
      pixels = Math.max(
        pixels,
        visibleDiameter(
          camera,
          center,
          instance.getMaxScaleOnAxis() * 0.5,
          renderer.domElement.clientHeight,
        ),
      );
      if (showDetail(pixels, 24, near)) break;
    }
    near = showDetail(pixels, 24, near);
    if (near && !fine && !pending && now() >= retryAt) {
      pending = true;
      Promise.resolve(load()).then(
        (geometry) => {
          fine = geometry;
        },
        () => {
          pending = false;
          retryAt = now() + 5000;
        },
      );
    }
    fruit.geometry = near && fine ? fine : base;
  };
  return () => {
    fruit.onAfterRender = previous;
    fruit.geometry = base;
  };
}
