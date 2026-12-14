// @vitest-environment node
import { Children, isValidElement, type ReactNode } from "react";
import { expect, it, vi } from "vitest";
import { createCoveSession } from "../integration/simulation";
import CoveScene from "./CoveScene";

vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useMemo: (factory: () => unknown) => factory(),
}));

it("keeps established trees without inventing earned rotation", () => {
  const scene = CoveScene({
    integration: { ...createCoveSession().current, placements: {} },
    smoothRotationsRef: { current: {} },
    dynamicAnchors: new Map(),
  });
  const rotationss: number[] = [];
  const visit = (children: ReactNode) =>
    Children.forEach(children, (child) => {
      if (
        !isValidElement<{
          rotations?: number;
          smoothRotation?: () => number;
          children?: ReactNode;
        }>(child)
      )
        return;
      if (child.props.rotations !== undefined)
        rotationss.push(child.props.rotations);
      if (child.props.smoothRotation)
        rotationss.push(child.props.smoothRotation());
      visit(child.props.children);
    });
  visit(scene);
  expect(rotationss.length).toBeGreaterThan(0);
  expect(rotationss.every((rotations) => rotations === 0)).toBe(true);
});
