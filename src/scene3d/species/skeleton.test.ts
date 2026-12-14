import { describe, expect, it } from "vitest";
import { buildDurianSkeleton } from "./durian";
import { buildCacaoSkeleton } from "./cacao";
import { buildJackfruitSkeleton } from "./jackfruit";
import { axisPoint, evaluateSkeleton, type Skeleton } from "./skeleton";

const skeletons = [
  ["durian", buildDurianSkeleton(7)],
  ["cacao", buildCacaoSkeleton(7)],
  ["jackfruit", buildJackfruitSkeleton(7)],
] as const;

describe.each(skeletons)("%s skeleton", (_name, skeleton) => {
  it("attaches every axis to an earlier parent in the topology", () => {
    skeleton.axes.forEach((axis, index) => {
      expect(axis.id).toBe(index);
      if (axis.parent < 0) return;
      expect(axis.parent).toBeLessThan(index);
      const parent = skeleton.axes[axis.parent];
      expect(axis.attachAt).toBeLessThanOrEqual(parent.maxLength + 1e-6);
    });
  });

  it("keeps every axis connected at its attachment point", () => {
    const poses = evaluateSkeleton(skeleton, 3);
    skeleton.axes.forEach((axis, index) => {
      const pose = poses[index];
      expect(pose.length).toBeLessThanOrEqual(axis.maxLength + 1e-6);
      if (axis.parent < 0) return;
      const parentPose = poses[axis.parent];
      const anchor = axisPoint(
        skeleton.axes[axis.parent],
        parentPose,
        Math.min(axis.attachAt, parentPose.length),
      ).position;
      expect(pose.origin[0]).toBeCloseTo(anchor[0], 6);
      expect(pose.origin[1]).toBeCloseTo(anchor[1], 6);
      expect(pose.origin[2]).toBeCloseTo(anchor[2], 6);
    });
  });

  it("keeps the same topology at every rotation for one seed", () => {
    const ids = (rotation: number) =>
      evaluateSkeleton(skeleton, rotation).map((_pose, index) => index);
    expect(ids(3)).toEqual(ids(30));
    expect(evaluateSkeleton(skeleton, 30)).toHaveLength(skeleton.axes.length);
  });

  it("retains established wood through local renewal", () => {
    const early = evaluateSkeleton(skeleton, 4);
    const late = evaluateSkeleton(skeleton, 6);
    for (let index = 0; index < skeleton.axes.length; index += 1) {
      if (late[index].vitality < 1) continue;
      expect(late[index].length).toBe(early[index].length);
    }
  });

  it("keeps branch tips above the ground", () => {
    const poses = evaluateSkeleton(skeleton, 2);
    skeleton.axes.forEach((axis, index) => {
      const pose = poses[index];
      if (pose.length <= 0) return;
      const tip = axisPoint(axis, pose, pose.length).position;
      expect(tip[1]).toBeGreaterThan(-0.01);
    });
  });
});

describe("axis points", () => {
  it("places the tip of a straight vertical trunk at its length", () => {
    const skeleton = buildDurianSkeleton(2);
    const poses = evaluateSkeleton(skeleton, 10);
    const trunk = skeleton.axes[0];
    const tip = axisPoint(trunk, poses[0], poses[0].length);
    expect(tip.position[1]).toBeCloseTo(poses[0].length, 6);
    expect(tip.tangent[1]).toBeCloseTo(1, 6);
  });
});

describe("root offsets", () => {
  it("anchors a root axis at its offset, so a mat can hold several stems", () => {
    const stem: Skeleton["axes"][number] = {
      id: 0,
      parent: -1,
      kind: "trunk",
      storey: 0,
      attachAt: 0,
      azimuth: 0,
      elevation: Math.PI / 2,
      sagPerMetre: 0,
      maxLength: 3,
      maxRadius: 0.1,
      flatten: [1, 1],
      rings: 2,
      sides: 4,
      offset: [2, 0, -1],
    };
    const skeleton: Skeleton = {
      species: "durian",
      seed: 1,
      axes: [stem],
      height: 3,
    };
    const [pose] = evaluateSkeleton(skeleton, 10);
    expect(pose.origin).toEqual([2, 0, -1]);
    const tip = axisPoint(stem, pose, pose.length).position;
    expect(tip[0]).toBeCloseTo(2);
    expect(tip[2]).toBeCloseTo(-1);
    expect(tip[1]).toBeGreaterThan(2.9);
  });
});
