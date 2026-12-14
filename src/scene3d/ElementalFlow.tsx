import { receiveAppearance } from "./elementalAppearance";
import {
  CONTACT_LIMIT,
  exchangePosition,
  receptionKey,
  selectSceneExchanges,
  selectMaterialReturns,
  showPollinationVisits,
  type ExchangeView,
  type SceneReceipt,
} from "./exchangePresentation";
import { Vector3 } from "three";
import { useEffect, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import type { CoveSession } from "../integration/simulation";
import {
  inspectExchange,
  traceExchanges,
  type PortReading,
  type ExchangeFocus,
} from "../integration/exchange";
import type { MaterialReturn } from "../integration/return-store";
import { createExchangeMarks } from "./exchangeMarks";
import { useReducedMotionPref } from "./motion";
import { smoothstep } from "./species/curves";

// One model round lasts a second. Let visible exchanges breathe across several rounds.
const GLOW_PERIOD = 6;
const TRACE_LIMIT = 18;
const RETURN_LIMIT = 24;
const clamp = (value: number) => Math.max(0, Math.min(1, value));
/** Attention changes legibility only. No visual callback can credit the ledger. */
export default function ElementalFlow({
  session,
  exchange,
}: {
  session: CoveSession;
  exchange: ExchangeView;
}) {
  const reduced = useReducedMotionPref();
  const { receptions } = exchange;
  const projected = useMemo(() => new Vector3(), []);
  useFrame(() => exchange.visits.clear(), -1);
  const marks = useMemo(
    () =>
      createExchangeMarks(
        TRACE_LIMIT * 3 + RETURN_LIMIT * 2 + 8 + CONTACT_LIMIT,
      ),
    [],
  );
  const view = useMemo(
    () => ({
      round: -1,
      focus: null as ExchangeFocus | null,
      traces: [] as SceneReceipt[],
      waiting: [] as PortReading[],
      current: [] as MaterialReturn[],
      previous: [] as MaterialReturn[],
    }),
    [],
  );
  useEffect(() => () => marks.dispose(), [marks]);
  useFrame(({ camera }) => {
    const state = session.current;
    if (view.round !== state.round || view.focus !== session.focus) {
      const cycle = Math.floor(state.round / GLOW_PERIOD);
      if (view.round !== state.round) {
        view.previous = view.current;
        view.current = selectMaterialReturns(
          state.returns,
          RETURN_LIMIT,
          cycle,
        );
      }
      view.round = state.round;
      view.focus = session.focus;
      const justReturned = new Set(view.previous.map((release) => release.id));
      view.traces = selectSceneExchanges(
        view.focus
          ? traceExchanges(state.exchanges, view.focus)
          : exchange.receipts,
        TRACE_LIMIT,
        cycle,
        (trace) => {
          if (!view.focus && trace.source?.id === trace.receiver.id) return 0;
          const position = exchangePosition(trace.receiver, exchange.anchors);
          projected.set(...position).project(camera);
          if (
            !view.focus &&
            (Math.abs(projected.x) > 1.15 ||
              Math.abs(projected.y) > 1.15 ||
              projected.z < -1 ||
              projected.z > 1)
          )
            return 0;
          const distance = camera.position.distanceTo(
            projected.set(...position),
          );
          return (
            (trace.source && justReturned.has(trace.source.id) ? 2 : 1) /
            (1 + distance * 0.05)
          );
        },
      );
      view.waiting = view.focus?.element
        ? inspectExchange(state.exchanges, view.focus)
            .filter((reading) => reading.amount - reading.matched > 1e-8)
            .sort((a, b) => b.amount - b.matched - (a.amount - a.matched))
            .slice(0, 8)
        : [];
    }
    for (const reception of receptions.values()) reception.strength = 0;
    marks.begin();
    for (const hit of exchange.contacts) {
      const { age } = hit;
      const spread = reduced ? 0.65 : 1 - (1 - age) ** 2;
      marks.write(
        "fire",
        hit.x,
        hit.y + Math.min(0.06, hit.radius * 0.14),
        hit.z,
        hit.radius * (0.52 + spread),
        hit.strength * (1 - smoothstep(0.16, 1, age)),
        0.18,
      );
    }
    const p = clamp(session.progress);
    const phase = ((state.round % GLOW_PERIOD) + p) / GLOW_PERIOD;
    const envelope = reduced ? 0.42 : Math.sin(Math.PI * phase) ** 2;
    const proximity = (x: number, y: number, z: number) =>
      1 -
      smoothstep(
        12,
        42,
        Math.hypot(
          camera.position.x - x,
          camera.position.y - y,
          camera.position.z - z,
        ),
      );
    for (const trace of view.traces) {
      const [rx, ry, rz] = exchangePosition(trace.receiver, exchange.anchors);
      const near = proximity(rx, ry, rz);
      const inspected = Boolean(view.focus);
      const attention = inspected ? 0.07 + near * 0.12 : 0.025 + near * 0.075;
      const weight = clamp(Math.sqrt(trace.amount) * 28);
      const pollination = trace.source?.mechanism === "pollination";
      const visit = pollination ? (exchange.visits.get(trace.id) ?? 0) : 1;
      const strength =
        attention * (pollination ? visit : envelope) * (0.2 + weight * 0.8);
      const receiving = reduced ? 0.6 : smoothstep(0.35, 0.85, phase);
      receiveAppearance(
        receptions,
        receptionKey(trace.receiver),
        trace.element,
        strength * (pollination ? 1 : receiving) * 0.55,
      );
      // Ambient receipts read through the living form; their paths appear only on inspection.
      if (!trace.source) continue;
      const [sx, sy, sz] = exchangePosition(trace.source, exchange.anchors);
      const aerial =
        trace.element === "fire" ||
        trace.element === "air" ||
        exchange.anchors.has(trace.receiver.owner ?? "");
      const radius = aerial ? 0.1 + weight * 0.14 : 0.2 + weight * 0.36;
      // The open boundary receives before its interior settles; Earth receipt
      // never advances growth independently of the limiting elemental fill.
      marks.write(
        trace.element,
        rx,
        ry,
        rz,
        radius * (1.12 - receiving * 0.12),
        strength,
        receiving,
        aerial ? camera.quaternion : undefined,
      );
      if (inspected && near > 0.12) {
        marks.write(
          trace.element,
          sx,
          sy,
          sz,
          radius * (0.3 + phase * 0.25),
          strength * (1 - receiving),
          -1,
          aerial ? camera.quaternion : undefined,
        );
        if (!reduced) {
          const t = smoothstep(0.08, 0.78, phase);
          const lift =
            Math.sin(Math.PI * t) *
            Math.min(0.5, Math.hypot(rx - sx, rz - sz) * 0.06);
          marks.write(
            trace.element,
            sx + (rx - sx) * t,
            sy + (ry - sy) * t + lift,
            sz + (rz - sz) * t,
            0.055 + weight * 0.045,
            strength * 0.8,
            -1,
            camera.quaternion,
          );
        }
      }
    }
    showPollinationVisits(exchange, (trace) => {
      const [x, y, z] = trace.receiver.position;
      return (view.focus ? 0.09 : 0.025) + proximity(x, y, z) * 0.09;
    });
    for (const [events, elapsed] of [
      [view.current, 0],
      [view.previous, 1],
    ] as const) {
      for (const release of events) {
        const age = p + elapsed - release.fraction;
        if (age < 0 || age >= 1.6) continue;
        const [x, y, z] = release.site.position;
        const near = proximity(x, y, z);
        const selected =
          view.focus?.owner === release.site.owner &&
          (!view.focus.element || view.focus.element === release.site.element);
        const conspicuous =
          release.site.kind === "fruit" || release.site.kind === "stem";
        const appearance =
          smoothstep(0, 0.55, age) * (1 - smoothstep(0.65, 1.6, age));
        marks.write(
          release.site.element,
          x,
          y,
          z,
          (conspicuous ? 0.5 : 0.2) + age * 0.25,
          (selected ? 0.15 : conspicuous ? 0.09 + near * 0.06 : near * 0.075) *
            (reduced ? 0.5 : appearance),
        );
      }
    }
    for (const reading of view.waiting) {
      const [x, y, z] = exchangePosition(reading.port, exchange.anchors);
      const near = proximity(x, y, z);
      const aerial =
        reading.element === "fire" ||
        reading.element === "air" ||
        exchange.anchors.has(reading.port.owner ?? "");
      marks.write(
        reading.element,
        x,
        y,
        z,
        0.32,
        near * 0.09,
        reading.role === "capacity" ? 0 : -1,
        aerial ? camera.quaternion : undefined,
      );
    }
    marks.end();
  }, -0.25);
  return <primitive object={marks.mesh} />;
}
