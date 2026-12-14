import { act } from "react";
import { createRoot } from "react-dom/client";
import { PerspectiveCamera, Vector3 } from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { expect, it, vi } from "vitest";
import { loadModel, useAnimalMesh } from "./animalMesh";

it("retries a failed animal model on the next visit and stays idle between visits", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  const request = vi
    .spyOn(GLTFLoader.prototype, "loadAsync")
    .mockRejectedValue(new Error("offline"));
  let animal!: ReturnType<typeof useAnimalMesh>;
  function Probe() {
    animal = useAnimalMesh("cow", true);
    return null;
  }
  const camera = new PerspectiveCamera(45, 1, 0.1, 100);
  const visit = (x: number) =>
    act(async () => animal.observe(camera, new Vector3(x, 0, -5), 1.25, 600));
  try {
    await act(async () => root.render(<Probe />));
    await visit(0);
    await visit(0);
    expect(request).toHaveBeenCalledTimes(1);
    await visit(100);
    await visit(0);
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith("/cove/cow-base.glb");
  } finally {
    act(() => root.unmount());
    request.mockRestore();
    vi.unstubAllGlobals();
  }
});

it("shares an in-flight detail request across repeated selections and retries after a failure", async () => {
  const request = vi
    .spyOn(GLTFLoader.prototype, "loadAsync")
    .mockRejectedValue(new Error("offline"));
  try {
    await Promise.allSettled([
      loadModel("duck", "detail"),
      loadModel("duck", "detail"),
    ]);
    expect(request).toHaveBeenCalledTimes(1);
    await expect(loadModel("duck", "detail")).rejects.toThrow("offline");
    expect(request).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenLastCalledWith("/cove/duck-detail.glb");
  } finally {
    request.mockRestore();
  }
});
