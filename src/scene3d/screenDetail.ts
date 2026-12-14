import { Vector3, type Camera } from "three";

const view = new Vector3();

/** Apparent diameter in CSS pixels. A subject outside the camera contributes zero. */
export function visibleDiameter(
  camera: Camera,
  center: Vector3,
  radius: number,
  height: number,
) {
  view.copy(center).applyMatrix4(camera.matrixWorldInverse);
  const depth = -view.z;
  if (depth <= 0) return 0;
  const projection = camera.projectionMatrix.elements;
  if (
    Math.abs(view.x) * projection[0] > depth + radius * projection[0] ||
    Math.abs(view.y) * projection[5] > depth + radius * projection[5]
  )
    return 0;
  return (height * projection[5] * radius) / depth;
}

/** Leave a band between entering and leaving a representation while the camera moves. */
export function showDetail(
  pixels: number,
  threshold: number,
  alreadyDetailed: boolean,
) {
  return pixels >= threshold * (alreadyDetailed ? 0.75 : 1);
}
