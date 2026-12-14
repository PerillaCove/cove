import { expect, it } from "vitest";
import { ShaderLib, type WebGLRenderer } from "three";
import { canopyDepth, createFoliageMaterial } from "./foliageMaterial";

it("keeps leaf and shadow movement together without advancing a second view", () => {
  const leaf = createFoliageMaterial({ flutter: 1 });
  const depth = canopyDepth(1, false);
  const inline = {} as WebGLRenderer;
  const expanded = {} as WebGLRenderer;
  function clock(
    material: typeof leaf | typeof depth,
    renderer: WebGLRenderer,
  ) {
    const shader = {
      ...ShaderLib.standard,
      uniforms: { ...ShaderLib.standard.uniforms },
    };
    material.onBeforeCompile(
      shader as Parameters<typeof material.onBeforeCompile>[0],
      renderer,
    );
    return shader.uniforms.uWindTime;
  }
  const resting = clock(leaf, inline);
  const moving = clock(leaf, expanded);
  const shadow = clock(depth, expanded);
  const before = resting.value;
  moving.value += 1;
  expect(shadow.value).toBe(moving.value);
  expect(resting.value).toBe(before);
  leaf.dispose();
});
