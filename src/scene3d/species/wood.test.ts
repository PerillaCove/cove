import { describe, expect, it } from "vitest";
import { buildDurianSkeleton } from "./durian";
import { buildCacaoSkeleton } from "./cacao";
import { buildJackfruitSkeleton } from "./jackfruit";
import { evaluateSkeleton } from "./skeleton";
import { buildWoodLayout, matureBoundingRadius, writeWood } from "./wood";

describe.each([
  ["durian", buildDurianSkeleton(5)],
  ["cacao", buildCacaoSkeleton(5)],
  ["jackfruit", buildJackfruitSkeleton(5)],
] as const)("%s wood", (_name, skeleton) => {
  const layout = buildWoodLayout(skeleton);

  it("keeps the vertex and index counts independent of rotation", () => {
    const positions = new Float32Array(layout.vertexCount * 3);
    const normals = new Float32Array(layout.vertexCount * 3);
    for (const rotation of [0, 5, 20, 60]) {
      writeWood(
        skeleton,
        evaluateSkeleton(skeleton, rotation),
        layout,
        positions,
        normals,
      );
      expect(positions.length).toBe(layout.vertexCount * 3);
    }
    expect(layout.index.length % 3).toBe(0);
    for (const vertex of layout.index) {
      expect(vertex).toBeLessThan(layout.vertexCount);
    }
  });

  it("writes finite positions and unit normals at every rotation, zero-radius rings included", () => {
    const positions = new Float32Array(layout.vertexCount * 3);
    const normals = new Float32Array(layout.vertexCount * 3);
    for (const rotation of [0, 0.3, 4, 20, 60]) {
      writeWood(
        skeleton,
        evaluateSkeleton(skeleton, rotation),
        layout,
        positions,
        normals,
      );
      for (let i = 0; i < positions.length; i += 1) {
        expect(Number.isFinite(positions[i])).toBe(true);
        expect(Number.isFinite(normals[i])).toBe(true);
      }
      for (let i = 0; i < normals.length; i += 3) {
        const length = Math.hypot(normals[i], normals[i + 1], normals[i + 2]);
        expect(length).toBeCloseTo(1, 3);
      }
    }
  });

  it("retains established wood within its bounds", () => {
    const positions = new Float32Array(layout.vertexCount * 3);
    const normals = new Float32Array(layout.vertexCount * 3);
    const top = (rotation: number) => {
      writeWood(
        skeleton,
        evaluateSkeleton(skeleton, rotation),
        layout,
        positions,
        normals,
      );
      let max = -Infinity;
      for (let i = 1; i < positions.length; i += 3)
        max = Math.max(max, positions[i]);
      return max;
    };
    expect(top(2)).toBe(top(8));
    expect(top(8)).toBe(top(25));
    expect(top(60)).toBeLessThanOrEqual(matureBoundingRadius(skeleton) * 2);
  });
});

describe("wood seams", () => {
  it("uses a species' own bounding radius when it gives one", () => {
    const skeleton = buildDurianSkeleton(5);
    expect(matureBoundingRadius({ ...skeleton, boundingRadius: 3 })).toBe(3);
    expect(matureBoundingRadius(skeleton)).toBeGreaterThan(3);
  });
});
