import { act, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { BufferGeometry, ShaderMaterial, Vector3 } from "three";
import Pond from "./Pond";

vi.mock("@react-three/fiber", () => ({ useFrame: () => {} }));
vi.mock("./motion", () => ({ useReducedMotionPref: () => false }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("owns water per view, cleans it up, and shares immutable lily geometry", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.createElement("div"));
  const views: { water: ShaderMaterial; lilies: BufferGeometry[] }[] = [];
  // Run Pond's real React lifecycle while inspecting its scene description;
  // geometry/material ownership does not require a WebGL context.
  function Inspect({ index, sun }: { index: number; sun: Vector3 }) {
    const output = Pond({ sunDirection: sun });
    const children = output.props.children;
    views[index] = {
      water: children[0].props.material,
      lilies: children[2].map(
        (lily: ReactElement<{ geometry: BufferGeometry }>) =>
          lily.props.geometry,
      ),
    };
    return null;
  }
  const firstSun = new Vector3(1, 2, 3);
  const secondSun = new Vector3(3, 2, 1);
  const render = (sun: Vector3) =>
    act(() =>
      root.render(
        <>
          <Inspect index={0} sun={sun} />
          <Inspect index={1} sun={secondSun} />
        </>,
      ),
    );
  try {
    render(firstSun);
    const first = views[0].water;
    const survivor = views[1].water;
    expect(first).not.toBe(survivor);
    expect(first.uniforms.uTime).not.toBe(survivor.uniforms.uTime);
    const dispose = vi.spyOn(first, "dispose");
    const survivorDispose = vi.spyOn(survivor, "dispose");
    render(secondSun);
    expect(dispose).toHaveBeenCalledOnce();
    expect(survivorDispose).not.toHaveBeenCalled();
    expect(views[0].lilies).toHaveLength(6);
    expect(views[0].lilies[0]).toBeInstanceOf(BufferGeometry);
    expect(new Set([...views[0].lilies, ...views[1].lilies]).size).toBe(1);
    const geometryDispose = vi.spyOn(views[0].lilies[0], "dispose");
    const replacementDispose = vi.spyOn(views[0].water, "dispose");
    act(() => root.render(null));
    expect(replacementDispose).toHaveBeenCalledOnce();
    expect(survivorDispose).toHaveBeenCalledOnce();
    expect(geometryDispose).not.toHaveBeenCalled();
  } finally {
    act(() => root.unmount());
  }
});
