import {
  forwardRef,
  useContext,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { MapControls, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import HotspotMarker from "../HotspotMarker";
import { createWorldGraphics } from "./worldGraphics";
import { WorldGraphicsContext } from "./worldGraphicsContext";
import CoveScene from "./CoveScene";
import CovePoster from "../CovePoster";
import {
  SCENE_CAMERA,
  anchorKey,
  resolveHotspotAnchors,
  type HotspotAnchor,
} from "./layout";
import { prefersReducedMotion } from "./motion";
import { terrainHeight } from "./terrain";
import { COVE } from "./coast";
import { renderIntervalFor } from "./activity";
import {
  createPacerState,
  paceFrame,
  createDisplayCadence,
  sampleDisplayCadence,
} from "./pacer";
import { shadowRefreshDue } from "./shadowCadence";
import { drainSceneStats, sceneStats } from "./sceneStats";
import { useSceneActivity } from "./useSceneActivity";
import {
  QUALITY_PRESETS,
  detectDeviceHints,
  initialQualityTier,
  limitQuality,
  initialRenderBudget,
  declineBudget,
  promoteBudget,
  renderTargetFor,
  monitorBoundsFor,
  raiseTier,
  type QualityTier,
  type CovePresentation,
} from "./quality";
import CoveControls from "../integration/CoveControls";
import CausalGrowthSampler from "./CausalGrowthSampler";
import {
  createCoveSession,
  type CoveSession,
  type CoveIntegrationState,
} from "../integration/simulation";

const CENTER_ANIMATE_MS = 460;
/** Intro reveal: one slow full orbit around the cove, starting (and ending)
 * on the sun-facing view. Cancelled by any interaction. */
const INTRO_ORBIT_MS = 36000;
const CLICK_GUARD_DELTA = 5;

export interface Scene3DViewerHotspot {
  id: string;
  speciesName: string;
  shortLabel: string;
  x: number;
  y: number;
}

export interface Scene3DFocusTarget {
  x: number;
  y?: number;
  hotspotId?: string;
}

export interface Scene3DViewerHandle {
  focusHotspot: (
    target: Scene3DFocusTarget,
    options?: { animate?: boolean; framing?: "detail" | "context" },
  ) => void;
  resetView: () => void;
}

export interface Scene3DViewerProps {
  imageSrc: string;
  /** Renditions of the poster and the slot width that picks among them. */
  imageSrcSet?: string;
  imageSizes?: string;
  hotspots: Scene3DViewerHotspot[];
  activeHotspotId?: string | null;
  onExploreSelect?: (hotspotId: string, ingredientId?: string) => void;
  onBackgroundSelect?: () => void;
  onCoordinatePick?: (point: {
    projection: "flat";
    x: number;
    y: number;
  }) => void;
  autoPanHint?: boolean;
  legend?: React.ReactNode;
  attachNavigation?: (controls: {
    preview: (id: string | null) => void;
    focus: (id: string, detail: string) => void;
  }) => () => void;
  className?: string;
  coveSession?: CoveSession;
  presentation?: CovePresentation;
  maxQuality?: QualityTier;
  suspended?: boolean;
  showIntegration?: boolean;
  integrationAlongsideHeader?: boolean;
}

interface ProjectedMarker {
  key: string;
  id: string;
  speciesName: string;
  shortLabel: string;
  x: number;
  y: number;
  visible: boolean;
}

interface MapControlsLike {
  target: THREE.Vector3;
  update: () => void;
}

const easeInOutSine = (t: number): number => -(Math.cos(Math.PI * t) - 1) * 0.5;

const shallowMarkerListChanged = (
  previous: ProjectedMarker[],
  next: ProjectedMarker[],
): boolean => {
  if (previous.length !== next.length) return true;

  for (let idx = 0; idx < previous.length; idx += 1) {
    const a = previous[idx];
    const b = next[idx];
    if (
      a.key !== b.key ||
      a.visible !== b.visible ||
      Math.abs(a.x - b.x) > 0.2 ||
      Math.abs(a.y - b.y) > 0.2
    ) {
      return true;
    }
  }

  return false;
};

/** Presentation cadence only: one discrete exchange per shown interval. */
function TurnoverPlayback({
  session,
  displayStep,
  onReading,
}: {
  session: CoveSession;
  displayStep: number;
  onReading: (state: CoveIntegrationState) => void;
}) {
  const lastDisplay = useRef(-1);
  useFrame((_, delta) => {
    if (!session.playing) return;
    session.progress += Math.max(0, Math.min(delta, 0.1));
    if (session.progress >= 1) {
      session.progress -= 1;
      session.advance();
    }
    const display = Math.floor(
      (session.current.round + session.progress) / displayStep,
    );
    if (display !== lastDisplay.current) {
      lastDisplay.current = display;
      onReading(session.sample());
    }
  }, -3);
  return null;
}

/**
 * Compiles every shader program before the first frame, so the poster never
 * gives way to a frame that stalls the page on a dozen synchronous compiles.
 * Materials that appear later (a first fruit) compile as they come.
 */
function SceneWarmup({ onWarm }: { onWarm: () => void }) {
  const { gl, scene, camera } = useThree();
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => gl.compileAsync(scene, camera))
      .then(
        () => {
          if (!cancelled) onWarm();
        },
        (cause: unknown) => {
          if (!cancelled)
            setError(
              cause instanceof Error ? cause : new Error("Scene warmup failed"),
            );
        },
      );
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, onWarm]);

  if (error) throw error;
  return null;
}

/** Keep portrait framing open and the controls above the raised shoreline. */
function CoastalCamera({
  controlsRef,
}: {
  controlsRef: React.RefObject<MapControlsLike | null>;
}) {
  const world = useContext(WorldGraphicsContext)!;
  const home = useRef(new THREE.Vector3(...world.camera.target(1)));
  const { camera, size } = useThree();
  useLayoutEffect(() => {
    const perspective = camera as THREE.PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const controls = controlsRef.current;
    // Reframe a resting opening, never a reader's own pan or a selected subject.
    if (controls && controls.target.distanceToSquared(home.current) < 1e-6) {
      controls.target.set(...world.camera.target(aspect));
      controls.update();
    }
    home.current.set(...world.camera.target(aspect));
    perspective.fov = Math.min(
      70,
      THREE.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(SCENE_CAMERA.fov / 2)) /
              Math.min(1, aspect),
          ),
      ),
    );
    perspective.updateProjectionMatrix();
  }, [camera, size.width, size.height, controlsRef, world]);
  // MapControls updates at -1; clearance is applied before projection/rendering.
  useFrame(() => {
    camera.position.y = Math.max(
      camera.position.y,
      Math.max(
        COVE.waterLevel,
        terrainHeight(camera.position.x, camera.position.z),
      ) + 1.2,
    );
    camera.updateMatrixWorld();
  }, -0.5);
  return null;
}

/**
 * Drives fiber's render budget with the scene's own clock (pacer.ts).
 * Samples unpaced display callbacks before attempting higher immersive FPS.
 * A null interval holds the scene still.
 */
function FramePacer({
  intervalMs,
  onDisplayRate,
}: {
  intervalMs: number | null;
  onDisplayRate?: (fps: 60 | 90 | 120) => void;
}) {
  const advance = useThree((state) => state.advance);
  const pacerRef = useRef(createPacerState());
  const cadenceRef = useRef(createDisplayCadence());
  const intervalRef = useRef(intervalMs);
  useLayoutEffect(() => {
    intervalRef.current = intervalMs;
  }, [intervalMs]);
  const active = intervalMs !== null;

  useEffect(() => {
    if (!active) return undefined;
    const pacer = pacerRef.current;
    let frame = 0;
    const tick = (now: number) => {
      frame = requestAnimationFrame(tick);
      if (onDisplayRate) {
        const rate = sampleDisplayCadence(cadenceRef.current, now);
        if (rate !== null) onDisplayRate(rate);
      }
      const sceneTime = paceFrame(pacer, now, intervalRef.current!);
      if (sceneTime !== null) advance(sceneTime);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      // Rate changes retain actual elapsed time; suspension skips the pause.
      if (intervalRef.current === null) pacer.lastRenderMs = null;
    };
  }, [advance, active, onDisplayRate]);

  return null;
}

/** Shadows follow the tier cadence; quality changes request an immediate refresh. */
function FrameCadence({
  everyNth,
  dirtyRef,
}: {
  everyNth: number;
  dirtyRef: React.MutableRefObject<boolean>;
}) {
  const gl = useThree((state) => state.gl);
  const frameRef = useRef(0);

  useEffect(() => {
    gl.shadowMap.autoUpdate = false;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl]);

  useFrame(() => {
    frameRef.current += 1;
    if (!shadowRefreshDue(frameRef.current, everyNth, dirtyRef.current)) {
      return;
    }
    dirtyRef.current = false;
    gl.shadowMap.needsUpdate = true;
    sceneStats.shadowRefreshes += 1;
  });

  return null;
}

/** Development readout behind `?stats`: what a frame costs, twice a second. */
function SceneStatsReadout({
  target,
  tier,
}: {
  target: React.RefObject<HTMLElement>;
  tier: QualityTier;
}) {
  const gl = useThree((state) => state.gl);
  const sampleRef = useRef({ startedAt: 0, frames: 0 });

  useFrame(() => {
    const now = performance.now();
    const sample = sampleRef.current;
    if (sample.startedAt === 0) {
      sample.startedAt = now;
      drainSceneStats();
    }
    sample.frames += 1;
    const seconds = (now - sample.startedAt) / 1000;
    if (seconds < 0.5) return;
    const stats = drainSceneStats();
    // Still the previous frame's counts: the renderer resets them on render.
    const { calls, triangles } = gl.info.render;
    if (target.current) {
      target.current.textContent = [
        tier,
        `${(sample.frames / seconds).toFixed(0)} fps`,
        `${calls} draws`,
        `${(triangles / 1000).toFixed(0)}k tris`,
        `growth ${(stats.growthMs / sample.frames).toFixed(2)} ms/frame`,
        `shadows ${(stats.shadowRefreshes / seconds).toFixed(0)}/s`,
      ].join(" · ");
    }
    sample.startedAt = now;
    sample.frames = 0;
  });

  return null;
}

interface MarkerProjectorProps {
  hotspots: Scene3DViewerHotspot[];
  anchors: (HotspotAnchor | null)[];
  dynamicAnchors: Map<string, THREE.Vector3>;
  cameraRef: React.MutableRefObject<THREE.PerspectiveCamera | null>;
  onProjectedMarkersChange: (markers: ProjectedMarker[]) => void;
  onFirstFrame: () => void;
}

/**
 * Per-frame projection of anchor world positions to screen percent, with
 * epsilon-throttled React state updates (same pattern as the
 * equirectangular viewer's marker loop).
 */
function MarkerProjector({
  hotspots,
  anchors,
  dynamicAnchors,
  cameraRef,
  onProjectedMarkersChange,
  onFirstFrame,
}: MarkerProjectorProps) {
  const { camera } = useThree();
  const previousMarkersRef = useRef<ProjectedMarker[]>([]);
  const firstFrameRef = useRef(false);
  const directionRef = useRef(new THREE.Vector3());
  const toPointRef = useRef(new THREE.Vector3());
  const projectedRef = useRef(new THREE.Vector3());
  const pointRef = useRef(new THREE.Vector3());

  useEffect(() => {
    cameraRef.current = camera as THREE.PerspectiveCamera;
  }, [camera, cameraRef]);

  useFrame(() => {
    if (!firstFrameRef.current) {
      firstFrameRef.current = true;
      onFirstFrame();
    }

    camera.getWorldDirection(directionRef.current);

    const nextMarkers = hotspots.map((hotspot, index): ProjectedMarker => {
      const anchor = anchors[index];
      const key = anchor
        ? anchorKey(anchor.hotspotId, anchor.occurrenceIndex)
        : `${hotspot.id}:${index}`;

      if (!anchor) {
        return {
          key,
          id: hotspot.id,
          speciesName: hotspot.speciesName,
          shortLabel: hotspot.shortLabel,
          x: 0,
          y: 0,
          visible: false,
        };
      }

      const dynamic = dynamicAnchors.get(key);
      if (dynamic) {
        pointRef.current.copy(dynamic);
      } else {
        pointRef.current.set(...anchor.position);
      }

      toPointRef.current
        .copy(pointRef.current)
        .sub(camera.position)
        .normalize();
      const inFront = directionRef.current.dot(toPointRef.current) > 0;

      projectedRef.current.copy(pointRef.current).project(camera);
      const x = ((projectedRef.current.x + 1) / 2) * 100;
      const y = ((1 - projectedRef.current.y) / 2) * 100;

      return {
        key,
        id: hotspot.id,
        speciesName: hotspot.speciesName,
        shortLabel: hotspot.shortLabel,
        x,
        y,
        visible:
          inFront &&
          projectedRef.current.z >= -1 &&
          projectedRef.current.z <= 1 &&
          x >= 0 &&
          x <= 100 &&
          y >= 0 &&
          y <= 100,
      };
    });

    if (shallowMarkerListChanged(previousMarkersRef.current, nextMarkers)) {
      previousMarkersRef.current = nextMarkers;
      onProjectedMarkersChange(nextMarkers);
    }
  });

  return null;
}

const Scene3DViewer = forwardRef<Scene3DViewerHandle, Scene3DViewerProps>(
  function Scene3DViewer(
    {
      imageSrc,
      imageSrcSet,
      imageSizes,
      hotspots,
      activeHotspotId = null,
      onExploreSelect,
      onBackgroundSelect,
      onCoordinatePick,
      autoPanHint = true,
      legend,
      attachNavigation,
      className,
      suspended = false,
      coveSession,
      presentation = "inline",
      maxQuality = "high",
      showIntegration = false,
      integrationAlongsideHeader = false,
    },
    ref,
  ) {
    const [projectedMarkers, setProjectedMarkers] = useState<ProjectedMarker[]>(
      [],
    );
    const [previewHotspotId, setPreviewHotspotId] = useState<string | null>(
      null,
    );
    const [session] = useState(() => {
      if (coveSession) return coveSession;
      const created = createCoveSession();
      created.playing = !prefersReducedMotion();
      return created;
    });
    const [sceneIntegration, setSceneIntegration] = useState(() =>
      session.sample(),
    );
    const turnoverFrameRef = useRef<(() => void) | null>(null);
    const smoothRotationsRef = useMemo(
      () => ({ current: session.rotationsAt() }),
      [session],
    );
    const [sceneReady, setSceneReady] = useState(false);
    // The expanded reader may have advanced or paused this same session.
    useLayoutEffect(() => {
      if (suspended) return;
      setSceneIntegration(session.sample());
      session.rotationsAt(session.progress, smoothRotationsRef.current);
    }, [session, suspended, smoothRotationsRef]);

    const controlsRef = useRef<MapControlsLike | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const animationRafRef = useRef<number | null>(null);
    const autoPanSetupRafRef = useRef<number | null>(null);
    const userInteractedRef = useRef(false);
    const autoPanCompleteRef = useRef(false);
    const dynamicAnchorsRef = useRef<Map<string, THREE.Vector3>>(new Map());

    const anchors = useMemo(() => resolveHotspotAnchors(hotspots), [hotspots]);

    // Running costs: no frames off screen or behind another view, and a
    // rendering budget that starts from the device and follows the frame rate.
    const rootRef = useRef<HTMLDivElement>(null);
    const { onScreen, tabVisible } = useSceneActivity(rootRef);
    const [budget, setBudget] = useState(() =>
      initialRenderBudget(
        limitQuality(initialQualityTier(detectDeviceHints()), maxQuality),
      ),
    );
    const world = useMemo(createWorldGraphics, []);
    useEffect(() => () => world.dispose(), [world]);
    const cameraHome = world.camera;
    const tier = limitQuality(budget.tier, maxQuality);
    const quality = QUALITY_PRESETS[tier];
    const [reflectionDetail, setReflectionDetail] = useState<
      "full" | "reduced"
    >("full");
    const reflection =
      tier === "high" ? world.reflection[reflectionDetail] : undefined;
    const targetFps = renderTargetFor(
      { ...budget, tier },
      presentation,
      prefersReducedMotion(),
    );
    useEffect(() => {
      if (sceneReady) world.activate();
    }, [sceneReady, world]);
    const handleDisplayRate = useCallback(
      (fps: 60 | 90 | 120) =>
        setBudget((previous) => promoteBudget(previous, fps)),
      [],
    );
    const mayPromote =
      presentation === "immersive" &&
      tier === "high" &&
      !budget.refreshBlocked &&
      !prefersReducedMotion();
    const intervalMs = renderIntervalFor(
      { onScreen, tabVisible, suspended },
      targetFps,
    );
    // Nothing renders until the shaders are compiled (SceneWarmup).
    const [warm, setWarm] = useState(false);
    const handleWarm = useCallback(() => setWarm(true), []);
    // A quality change invalidates shadows immediately.
    const shadowDirtyRef = useRef(true);
    useEffect(() => {
      shadowDirtyRef.current = true;
    }, [tier]);
    const [showStats] = useState(
      () =>
        import.meta.env.DEV &&
        typeof window !== "undefined" &&
        new URLSearchParams(window.location.search).has("stats"),
    );
    const statsRef = useRef<HTMLPreElement>(null);

    const stopAnimation = useCallback(() => {
      if (animationRafRef.current !== null) {
        cancelAnimationFrame(animationRafRef.current);
        animationRafRef.current = null;
      }
    }, []);

    const stopAutoPanSetup = useCallback(() => {
      if (autoPanSetupRafRef.current !== null) {
        cancelAnimationFrame(autoPanSetupRafRef.current);
        autoPanSetupRafRef.current = null;
      }
    }, []);

    const handleInteractionStart = useCallback(() => {
      userInteractedRef.current = true;
      stopAnimation();
      stopAutoPanSetup();
    }, [stopAnimation, stopAutoPanSetup]);

    // rAF camera animation outside React, like EquirectangularViewer.animateYawPitch.
    const animateCamera = useCallback(
      (
        endTarget: THREE.Vector3,
        endPosition: THREE.Vector3,
        durationMs: number,
      ) => {
        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) return;

        stopAnimation();
        const startTarget = controls.target.clone();
        const startPosition = camera.position.clone();
        if (prefersReducedMotion()) {
          camera.position.copy(endPosition);
          controls.target.copy(endTarget);
          controls.update();
          return;
        }
        const startTime = performance.now();

        const tick = (now: number) => {
          const progress = Math.min(1, (now - startTime) / durationMs);
          const eased = easeInOutSine(progress);
          controls.target.lerpVectors(startTarget, endTarget, eased);
          camera.position.lerpVectors(startPosition, endPosition, eased);
          controls.update();

          if (progress < 1) {
            animationRafRef.current = requestAnimationFrame(tick);
          } else {
            animationRafRef.current = null;
          }
        };

        animationRafRef.current = requestAnimationFrame(tick);
      },
      [stopAnimation],
    );

    const resolveFocusIndex = useCallback(
      (target: Scene3DFocusTarget): number => {
        let bestIndex = -1;
        let bestScore = Infinity;

        hotspots.forEach((hotspot, index) => {
          if (target.hotspotId && hotspot.id !== target.hotspotId) return;
          if (!anchors[index]) return;

          // Disambiguate duplicate ids by nearest declared percent position.
          const dx = hotspot.x - target.x;
          const dy = target.y !== undefined ? hotspot.y - target.y : 0;
          const score = dx * dx + dy * dy;
          if (score < bestScore) {
            bestScore = score;
            bestIndex = index;
          }
        });

        return bestIndex;
      },
      [anchors, hotspots],
    );

    const view = useMemo<Scene3DViewerHandle>(
      () => ({
        focusHotspot: (target, options) => {
          const index = resolveFocusIndex(target);
          const anchor = index >= 0 ? anchors[index] : null;
          if (!anchor) return;

          const camera = cameraRef.current;
          const controls = controlsRef.current;
          if (!camera || !controls) return;

          // Focus motion supersedes any in-flight auto-pan hint.
          autoPanCompleteRef.current = true;
          stopAutoPanSetup();

          const key = anchorKey(anchor.hotspotId, anchor.occurrenceIndex);
          const dynamic = dynamicAnchorsRef.current.get(key);
          const point = dynamic
            ? dynamic.clone()
            : new THREE.Vector3(...anchor.position);

          const detailDistance =
            anchor.focusDistance ?? SCENE_CAMERA.defaultFocusDistance;
          const requestedDistance =
            options?.framing === "context"
              ? Math.max(detailDistance, SCENE_CAMERA.contextFocusDistance)
              : detailDistance;
          let fitDistance = requestedDistance;
          const direction = camera.position.clone().sub(controls.target);
          if (anchor.crownRadius && options?.framing !== "context") {
            // Look inland from the open water, midway between the ground and the
            // canopy marker. Fit both trunk height and crown width to the lens.
            const height = Math.max(
              1,
              point.y - terrainHeight(point.x, point.z),
            );
            point.y -= height * 0.42;
            const halfFov = Math.tan(
              THREE.MathUtils.degToRad(camera.fov * 0.5),
            );
            fitDistance =
              1.18 *
                Math.max(
                  (height * 0.68) / halfFov,
                  anchor.crownRadius / (halfFov * camera.aspect),
                ) +
              anchor.crownRadius * 0.4;
            if (anchor.shelter) {
              const [x, , z] = anchor.shelter.position;
              // Frame the pod-bearing trunk and the boughs above it together.
              point.lerp(
                new THREE.Vector3(
                  x,
                  terrainHeight(x, z) + anchor.shelter.markerOffset[1],
                  z,
                ),
                0.27,
              );
              const spread = Math.hypot(
                x - anchor.position[0],
                z - anchor.position[2],
              );
              fitDistance = Math.max(
                detailDistance,
                fitDistance,
                (spread * 0.75 + anchor.crownRadius * 0.5) /
                  (halfFov * camera.aspect),
              );
            }
          }
          if (options?.framing !== "context") {
            direction.set(COVE.x - point.x, 0, COVE.z - point.z).normalize();
            direction.y = anchor.crownRadius
              ? 0.16
              : anchor.hotspotId === "cow" || anchor.hotspotId === "chicken"
                ? 0.52
                : 0.32;
          }
          const distance = THREE.MathUtils.clamp(
            fitDistance,
            SCENE_CAMERA.minDistance,
            SCENE_CAMERA.maxDistance,
          );
          if (direction.lengthSq() < 1e-6) direction.set(0, 0.5, 1);
          direction.normalize();
          const endPosition = point
            .clone()
            .add(direction.multiplyScalar(distance));

          if (options?.animate === false) {
            stopAnimation();
            controls.target.copy(point);
            camera.position.copy(endPosition);
            controls.update();
            return;
          }

          animateCamera(point, endPosition, CENTER_ANIMATE_MS);
        },
        resetView: () => {
          autoPanCompleteRef.current = true;
          stopAutoPanSetup();
          animateCamera(
            new THREE.Vector3(
              ...cameraHome.target(cameraRef.current?.aspect ?? 1),
            ),
            new THREE.Vector3(...cameraHome.position),
            CENTER_ANIMATE_MS,
          );
        },
      }),
      [
        anchors,
        animateCamera,
        resolveFocusIndex,
        cameraHome,
        stopAnimation,
        stopAutoPanSetup,
      ],
    );

    const openingSelection = useRef(activeHotspotId);
    useEffect(() => {
      if (sceneReady && openingSelection.current) {
        const hotspot = hotspots.find(
          (item) => item.id === openingSelection.current,
        );
        if (hotspot)
          view.focusHotspot(
            { hotspotId: hotspot.id, x: hotspot.x, y: hotspot.y },
            { animate: false },
          );
        openingSelection.current = null;
      }
    }, [sceneReady, view, hotspots]);
    useImperativeHandle(ref, () => view, [view]);
    useEffect(() => {
      if (!attachNavigation || !sceneReady) return;
      return attachNavigation({
        preview: setPreviewHotspotId,
        focus(source, ingredient) {
          userInteractedRef.current = true;
          onExploreSelect?.(source, ingredient);
        },
      });
    }, [attachNavigation, sceneReady, onExploreSelect]);

    // Intro orbit: once the scene is live, a slow full 360° revolution around
    // the cove — opens facing the sun, sweeps through the front-lit side,
    // and settles back home. Cancelled by any interaction or tour focus,
    // skipped for reduced motion.
    useEffect(() => {
      if (!autoPanHint || !sceneReady) return undefined;
      if (autoPanCompleteRef.current || userInteractedRef.current) {
        return undefined;
      }

      if (prefersReducedMotion()) {
        autoPanCompleteRef.current = true;
        return undefined;
      }

      let cancelled = false;

      const tryStart = () => {
        if (
          cancelled ||
          autoPanCompleteRef.current ||
          userInteractedRef.current
        ) {
          autoPanSetupRafRef.current = null;
          return;
        }

        const camera = cameraRef.current;
        const controls = controlsRef.current;
        if (!camera || !controls) {
          autoPanSetupRafRef.current = requestAnimationFrame(tryStart);
          return;
        }

        autoPanCompleteRef.current = true;
        autoPanSetupRafRef.current = null;

        const startTime = performance.now();

        const tick = (now: number) => {
          if (userInteractedRef.current) {
            animationRafRef.current = null;
            return;
          }

          const progress = Math.min(1, (now - startTime) / INTRO_ORBIT_MS);
          world.camera.orbit(
            camera.position,
            easeInOutSine(progress),
            controls.target,
          );
          controls.update();

          if (progress < 1) {
            animationRafRef.current = requestAnimationFrame(tick);
          } else {
            animationRafRef.current = null;
          }
        };

        animationRafRef.current = requestAnimationFrame(tick);
      };

      autoPanSetupRafRef.current = requestAnimationFrame(tryStart);

      return () => {
        cancelled = true;
        stopAutoPanSetup();
      };
    }, [autoPanHint, sceneReady, stopAutoPanSetup, world]);

    useEffect(
      () => () => {
        stopAnimation();
        stopAutoPanSetup();
      },
      [stopAnimation, stopAutoPanSetup],
    );

    const handleSceneClick = useCallback(
      (event: ThreeEvent<MouseEvent>) => {
        if (event.delta > CLICK_GUARD_DELTA) return;
        handleInteractionStart();

        if (onCoordinatePick && cameraRef.current) {
          // Rough authoring aid: project the hit point to screen percent.
          const projected = event.point.clone().project(cameraRef.current);
          onCoordinatePick({
            projection: "flat",
            x: Number((((projected.x + 1) / 2) * 100).toFixed(2)),
            y: Number((((1 - projected.y) / 2) * 100).toFixed(2)),
          });
        }

        onBackgroundSelect?.();
      },
      [handleInteractionStart, onBackgroundSelect, onCoordinatePick],
    );

    const handleFirstFrame = useCallback(() => {
      setSceneReady(true);
    }, []);

    const visibleMarkers = useMemo(
      () =>
        showIntegration || previewHotspotId
          ? projectedMarkers.filter(
              (marker) =>
                marker.visible &&
                ((showIntegration && marker.id === activeHotspotId) ||
                  marker.id === previewHotspotId),
            )
          : [],
      [activeHotspotId, previewHotspotId, projectedMarkers, showIntegration],
    );
    const responsiveHeightClass = className
      ? ""
      : "h-[calc(100dvh-8.65rem)] md:h-auto";

    return (
      <div
        ref={rootRef}
        className={`relative z-10 min-h-0 flex-1 overflow-hidden rounded-2xl border border-emerald-200/25 bg-[rgba(5,11,8,0.88)] ${responsiveHeightClass} ${className ?? ""}`.trim()}
      >
        <div className="relative h-full w-full overflow-hidden">
          <WorldGraphicsContext.Provider value={world}>
            <Canvas
              className="h-full w-full touch-none"
              dpr={[1, quality.maxDpr]}
              shadows
              frameloop="never"
              gl={{ toneMappingExposure: 1.15 }}
              camera={{
                fov: SCENE_CAMERA.fov,
                near: 0.1,
                far: 400,
                position: cameraHome.position,
              }}
              onPointerMissed={() => {
                onBackgroundSelect?.();
              }}
            >
              <TurnoverPlayback
                session={session}
                displayStep={quality.displayStep}
                onReading={setSceneIntegration}
              />
              <CausalGrowthSampler
                session={session}
                integrationRef={smoothRotationsRef}
                turnoverFrameRef={turnoverFrameRef}
              />
              <CoveScene
                reflectShore={!!reflection}
                reflectionBudget={reflection}
                session={session}
                integration={sceneIntegration}
                smoothRotationsRef={smoothRotationsRef}
                dynamicAnchors={dynamicAnchorsRef.current}
                onSceneClick={handleSceneClick}
                quality={quality}
              />

              <SceneWarmup onWarm={handleWarm} />
              <FramePacer
                intervalMs={warm ? intervalMs : null}
                onDisplayRate={mayPromote ? handleDisplayRate : undefined}
              />
              <FrameCadence
                everyNth={quality.shadowEveryNthFrame}
                dirtyRef={shadowDirtyRef}
              />
              {showStats ? (
                <SceneStatsReadout target={statsRef} tier={tier} />
              ) : null}

              <PerformanceMonitor
                key={targetFps}
                bounds={() =>
                  targetFps === 60 && tier === "high"
                    ? [28, Infinity]
                    : monitorBoundsFor(tier, targetFps)
                }
                onDecline={() => {
                  if (
                    targetFps === 60 &&
                    tier === "high" &&
                    reflectionDetail === "full"
                  )
                    setReflectionDetail("reduced");
                  else setBudget(declineBudget);
                }}
                onIncline={() =>
                  setBudget((previous) => ({
                    ...previous,
                    tier: raiseTier(previous.tier),
                  }))
                }
                flipflops={3}
                onFallback={() =>
                  setBudget((previous) =>
                    previous.refreshFps > 60
                      ? declineBudget(previous)
                      : { ...previous, tier: "low" },
                  )
                }
              />

              <MarkerProjector
                hotspots={hotspots}
                anchors={anchors}
                dynamicAnchors={dynamicAnchorsRef.current}
                cameraRef={cameraRef}
                onProjectedMarkersChange={setProjectedMarkers}
                onFirstFrame={handleFirstFrame}
              />

              <MapControls
                ref={(instance) => {
                  controlsRef.current = instance as MapControlsLike | null;
                }}
                target={cameraHome.target(1)}
                enablePan
                enableZoom
                zoomToCursor
                enableRotate
                minDistance={SCENE_CAMERA.minDistance}
                maxDistance={SCENE_CAMERA.maxDistance}
                minPolarAngle={SCENE_CAMERA.minPolarAngle}
                maxPolarAngle={SCENE_CAMERA.maxPolarAngle}
                zoomSpeed={0.5}
                enableDamping
                dampingFactor={0.05}
                screenSpacePanning
                onStart={handleInteractionStart}
              />
              <CoastalCamera controlsRef={controlsRef} />
            </Canvas>
          </WorldGraphicsContext.Provider>

          {/* Poster crossfade: the preloaded panorama shows instantly, then
              fades out once the live scene has painted its first frame. */}
          <CovePoster
            src={imageSrc}
            srcSet={imageSrcSet}
            sizes={imageSizes}
            alt=""
            state={sceneReady ? "ready" : "loading"}
          />

          {showStats ? (
            <pre
              ref={statsRef}
              className="pointer-events-none absolute left-2 top-2 z-20 rounded bg-black/60 px-2 py-1 font-mono text-[11px] text-white/90"
            />
          ) : null}

          <div
            className={`pointer-events-none absolute inset-0 transition-opacity duration-700 ease-out ${
              sceneReady ? "opacity-100" : "opacity-0"
            }`}
          >
            {visibleMarkers.map((hotspot) => (
              <div key={hotspot.key}>
                <HotspotMarker
                  hotspot={hotspot}
                  isActive={hotspot.id === activeHotspotId}
                  isDimmed={false}
                  forceGlow={hotspot.id === previewHotspotId}
                />
              </div>
            ))}
          </div>

          {showIntegration && sceneReady ? (
            <CoveControls
              activeParticipantId={activeHotspotId}
              alongsideHeader={integrationAlongsideHeader}
              participants={hotspots}
              state={sceneIntegration}
              session={session}
              turnoverFrameRef={turnoverFrameRef}
              onParticipantPreview={setPreviewHotspotId}
              onParticipantSelect={(id) => {
                userInteractedRef.current = true;
                onExploreSelect?.(id);
              }}
            />
          ) : null}
        </div>

        {legend}
      </div>
    );
  },
);

export default Scene3DViewer;
