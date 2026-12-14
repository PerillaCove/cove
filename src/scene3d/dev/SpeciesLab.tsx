import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { Canvas, useThree } from "@react-three/fiber";
import { OrbitControls, Stats } from "@react-three/drei";
import SceneLighting from "../SceneLighting";
import Cow from "../species/Cow";
import SpeciesTree from "../species/SpeciesTree";
import { rotationAdvance } from "../../integration/renewal";
import { getSceneCapability } from "../species/capabilities";

type LabSpecies = "durian" | "cacao" | "jackfruit" | "banana" | "cow";

const SPECIES: LabSpecies[] = ["durian", "cacao", "jackfruit", "banana", "cow"];

const VIEW: Record<LabSpecies, { target: number; distance: number }> = {
  durian: { target: 5.5, distance: 26 },
  cacao: { target: 1.6, distance: 8 },
  jackfruit: { target: 5, distance: 26 },
  banana: { target: 1.8, distance: 9 },
  cow: { target: 0.7, distance: 4.5 },
};

function CameraForSpecies({ species }: { species: LabSpecies }) {
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    const view = VIEW[species];
    camera.position.set(0, view.target + view.distance * 0.25, view.distance);
    camera.lookAt(0, view.target, 0);
    camera.updateProjectionMatrix();
  }, [camera, species]);
  return null;
}

/** Inspect established forms and local renewal under controlled reception. */
export default function SpeciesLab() {
  const [params, setParams] = useSearchParams();
  const species = (
    SPECIES.includes(params.get("species") as LabSpecies)
      ? params.get("species")
      : "durian"
  ) as LabSpecies;
  const seed = Number(params.get("seed") ?? "7") || 7;
  const [rotations, setRotations] = useState(0);
  const [reception, setReception] = useState(1);
  const [playing, setPlaying] = useState(false);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!playing) return undefined;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      setRotations(
        (current) =>
          current +
          Math.min(dt, 0.1) *
            rotationAdvance([reception], getSceneCapability(species).rhythm),
      );
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [playing, reception, species]);

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    next.set(key, value);
    setParams(next, { replace: true });
  };

  const lines = useMemo(
    () => [
      `${getSceneCapability(species).rhythm} rhythm`,
      `${rotations.toFixed(3)} rotations`,
    ],
    [species, rotations],
  );
  const view = VIEW[species];

  return (
    <div className="relative h-dvh w-full bg-[#0d1712] text-neutral-100">
      <Canvas
        className="h-full w-full"
        dpr={[1, 1.75]}
        shadows
        gl={{ toneMappingExposure: 1.15 }}
        camera={{ fov: 45, near: 0.1, far: 400, position: [0, 8, 26] }}
      >
        <SceneLighting />
        <CameraForSpecies species={species} />
        <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[40, 48]} />
          <meshStandardMaterial color="#4f8a35" roughness={1} />
        </mesh>
        {species === "cow" ? (
          <Cow position={[0, 0, 0]} phase={1} seed={seed} />
        ) : (
          <SpeciesTree species={species} seed={seed} rotations={rotations} />
        )}
        <OrbitControls
          target={[0, view.target, 0]}
          maxPolarAngle={Math.PI * 0.49}
          enableDamping
        />
        <Stats />
      </Canvas>

      <form
        className="absolute left-3 top-3 z-10 flex w-72 flex-col gap-2 rounded-xl border border-white/15 bg-black/60 p-3 text-sm backdrop-blur-md"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className="flex items-center justify-between gap-2">
          Species
          <select
            className="rounded bg-black/40 px-2 py-1"
            value={species}
            onChange={(event) => setParam("species", event.target.value)}
          >
            {SPECIES.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center justify-between gap-2">
          Seed
          <input
            className="w-20 rounded bg-black/40 px-2 py-1"
            type="number"
            value={seed}
            onChange={(event) => setParam("seed", event.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span>
            Rotation {rotations.toFixed(2)}{" "}
            <button
              type="button"
              className="ml-2 rounded border border-white/25 px-2 py-0.5"
              onClick={() => setPlaying((value) => !value)}
            >
              {playing ? "Pause" : "Play"}
            </button>
          </span>
          <input
            type="range"
            min={0}
            max={4}
            step={0.01}
            value={rotations}
            onChange={(event) => {
              setPlaying(false);
              const next = Number(event.target.value);
              setRotations(next);
            }}
          />
        </label>
        <label className="flex flex-col gap-1">
          Reception {Math.round(reception * 100)}%
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={reception}
            onChange={(event) => setReception(Number(event.target.value))}
          />
        </label>
        <ul className="m-0 list-none p-0 font-mono text-xs text-neutral-300">
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </form>
    </div>
  );
}
