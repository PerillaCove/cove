import { assert, expect, it, vi } from "vitest";
import { PerspectiveCamera, type InstancedMesh } from "three";
import { createCoveSession } from "../integration/simulation";
import { createExchangeView } from "./exchangePresentation";

const lifecycle = vi.hoisted(() => ({
  frames: [] as {
    run: (state: { camera: PerspectiveCamera }) => void;
    priority: number;
  }[],
  cleanups: [] as (() => void)[],
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof import("react")>()),
  useMemo: (factory: () => unknown) => factory(),
  useEffect: (effect: () => (() => void) | undefined) => {
    const cleanup = effect();
    if (cleanup) lifecycle.cleanups.push(cleanup);
  },
}));
vi.mock("@react-three/fiber", () => ({
  useFrame: (
    run: (state: { camera: PerspectiveCamera }) => void,
    priority = 0,
  ) => lifecycle.frames.push({ run, priority }),
}));
vi.mock("./motion", () => ({ useReducedMotionPref: () => false }));
import ElementalFlow from "./ElementalFlow";

it("writes finite active instance matrices when the default banana releases material", () => {
  const session = createCoveSession();
  const bananaFruitReturn = () =>
    session.current.returns.find(
      (event) =>
        event.site.kind === "fruit" &&
        event.site.owner.startsWith("banana:") &&
        event.amount > 0,
    );
  for (let round = 0; round < 32 && !bananaFruitReturn(); round++)
    session.advance();
  const release = bananaFruitReturn();
  assert.isDefined(release);
  session.progress = Math.min(0.99, release.fraction + 0.15);
  const before = structuredClone(session.current);
  try {
    const rendered = ElementalFlow({
      session,
      exchange: createExchangeView(session),
    });
    const camera = new PerspectiveCamera(55, 1, 0.1, 1000);
    camera.position.set(0, 10, 20);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    for (const { run } of lifecycle.frames.sort(
      (a, b) => a.priority - b.priority,
    ))
      run({ camera });
    const mesh = rendered.props.object as InstancedMesh;
    expect(mesh.count).toBeGreaterThan(0);
    expect(
      Array.from(mesh.instanceMatrix.array.slice(0, mesh.count * 16)).every(
        Number.isFinite,
      ),
    ).toBe(true);
    expect(session.current).toEqual(before);
  } finally {
    lifecycle.cleanups.forEach((cleanup) => cleanup());
    lifecycle.frames.length = lifecycle.cleanups.length = 0;
  }
});
