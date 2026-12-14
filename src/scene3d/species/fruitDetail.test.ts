// @vitest-environment node
import {
  BufferGeometry,
  InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
} from "three";
import { expect, it, vi } from "vitest";
import { refineVisibleFruit } from "./fruitDetail";

it("keeps late close-up geometry out of distant and unmounted views", async () => {
  const base = new BufferGeometry(),
    fine = new BufferGeometry();
  const mesh = new InstancedMesh(base, new MeshBasicMaterial(), 1);
  const camera = new PerspectiveCamera(50, 1, 0.1, 1000);
  let resolve!: (geometry: BufferGeometry) => void;
  const load = vi.fn(
    () =>
      new Promise<BufferGeometry>((done) => {
        resolve = done;
      }),
  );
  let now = 0;
  const stop = refineVisibleFruit(mesh, load, () => now);
  const render = (depth: number) => {
    now += 250;
    mesh.setMatrixAt(0, new Matrix4().makeTranslation(0, 0, -depth));
    mesh.onAfterRender(
      {
        getRenderTarget: () => null,
        domElement: { clientHeight: 700 },
      } as never,
      {} as never,
      camera,
      mesh.geometry,
      mesh.material,
      {} as never,
    );
  };
  render(100);
  expect(load).not.toHaveBeenCalled();
  render(3);
  render(3);
  expect(load).toHaveBeenCalledTimes(1);
  render(100);
  resolve(fine);
  await Promise.resolve();
  render(100);
  expect(mesh.geometry).toBe(base);
  render(3);
  expect(mesh.geometry).toBe(fine);
  stop();
  expect(mesh.geometry).toBe(base);
  render(3);
  expect(mesh.geometry).toBe(base);
});
