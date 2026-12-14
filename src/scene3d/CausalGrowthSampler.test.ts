import { expect, it, vi } from "vitest";
import { createCoveSession } from "../integration/simulation";
import CausalGrowthSampler from "./CausalGrowthSampler";

const frame = vi.hoisted(() => ({ run: () => {} }));
vi.mock("@react-three/fiber", () => ({
  useFrame: (callback: () => void) => {
    frame.run = callback;
  },
}));

it("renders the supplied session without creating exchange", () => {
  const session = createCoveSession({ environmentScale: 0 });
  const integrationRef = { current: {} as Record<string, number> };
  CausalGrowthSampler({ session, integrationRef });
  for (const progress of [0, 0.125, 0.5, 1]) {
    session.progress = progress;
    frame.run();
    expect(session.current.round).toBe(0);
    expect(
      Object.values(integrationRef.current).every((value) => value === 0),
    ).toBe(true);
  }
});
