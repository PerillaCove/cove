import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MutableRefObject,
} from "react";
import IntegrationInstrument, {
  IntegrationGlyph,
} from "./IntegrationInstrument";
import type { CoveIntegrationState, CoveSession } from "./simulation";
import { PT_GLASS_CONTROL, PT_GLASS_SURFACE_STRONG } from "../uiClasses";

import type { ElementId } from "./math";
import { LABELS } from "../labels";

interface CoveParticipant {
  id: string;
  shortLabel: string;
}

type OpenPanel = "integration" | "participants" | null;

interface CoveControlsProps {
  activeParticipantId?: string | null;
  alongsideHeader?: boolean;
  participants: readonly CoveParticipant[];
  state: CoveIntegrationState;
  session: CoveSession;
  turnoverFrameRef: MutableRefObject<(() => void) | null>;
  onParticipantPreview: (participantId: string | null) => void;
  onParticipantSelect: (participantId: string) => void;
}

const CONTROL_CLASS = `flex h-11 items-center justify-center rounded-[11px] border transition hover:border-emerald-900/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-800/40 dark:hover:border-emerald-100/50 dark:focus-visible:ring-emerald-200/60 ${PT_GLASS_CONTROL}`;

export default function CoveControls({
  activeParticipantId = null,
  alongsideHeader = false,
  participants,
  state,
  session,
  turnoverFrameRef,
  onParticipantPreview,
  onParticipantSelect,
}: CoveControlsProps) {
  const [openPanel, setOpenPanel] = useState<OpenPanel>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const integrationPercent = Math.round(state.total.integration * 100);

  useLayoutEffect(() => {
    const groups = Array.from(
      rootRef.current?.querySelectorAll<SVGGElement>("[data-turnover]") ?? [],
    );
    const accumulation = session.accumulationAt();
    const update = () => {
      session.accumulationAt(session.progress, accumulation);
      for (const group of groups) {
        const element = group.dataset.turnover as ElementId | "total";
        // A revolution represents ten normalized reference amounts. The total
        // combines four ledgers; neither marker depends on a render clock.
        const amount =
          element === "total"
            ? accumulation.total / 4
            : accumulation.elements[element];
        const center = group.dataset.center;
        group.setAttribute(
          "transform",
          `rotate(${amount * 36} ${center} ${center})`,
        );
      }
    };
    turnoverFrameRef.current = update;
    update();
    return () => {
      turnoverFrameRef.current = null;
    };
  }, [session, turnoverFrameRef, openPanel]);

  const close = useCallback(() => {
    setOpenPanel(null);
    onParticipantPreview(null);
  }, [onParticipantPreview]);

  const toggle = (panel: Exclude<OpenPanel, null>) => {
    setOpenPanel((current) => (current === panel ? null : panel));
    onParticipantPreview(null);
  };

  useEffect(() => {
    if (!openPanel) return undefined;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (
        rootRef.current?.contains(target) ||
        (openPanel === "participants" &&
          target.closest(".pt-hotspot-detail-panel"))
      ) {
        return;
      }
      close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
    };
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [close, openPanel]);

  return (
    <div
      ref={rootRef}
      className={`absolute z-30 ${
        alongsideHeader ? "pt-cove-controls" : "left-3 top-3 md:left-4 md:top-4"
      }`}
    >
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={`${CONTROL_CLASS} w-11 ${
            openPanel === "integration"
              ? "ring-1 ring-emerald-800/40 dark:ring-emerald-100/60"
              : ""
          }`}
          onClick={() => toggle("integration")}
          aria-expanded={openPanel === "integration"}
          aria-label={`${
            openPanel === "integration" ? "Close" : "Open"
          } integration and turnover: ${integrationPercent} percent integrated now`}
        >
          <IntegrationGlyph state={state} />
        </button>
        <button
          type="button"
          className={`${CONTROL_CLASS} w-11 ${
            openPanel === "participants"
              ? "ring-1 ring-emerald-800/40 dark:ring-emerald-100/60"
              : ""
          }`}
          onClick={() => toggle("participants")}
          aria-expanded={openPanel === "participants"}
          aria-label={LABELS.coveExplore}
        >
          <svg
            viewBox="0 0 24 24"
            width="22"
            height="22"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="8.5" />
            <path d="m16 8-2.5 5.5L8 16l2.5-5.5Z" />
          </svg>
        </button>
      </div>

      {openPanel === "integration" ? (
        <div className="mt-2 pt-cove-reading overflow-y-auto overscroll-contain rounded-2xl">
          <IntegrationInstrument state={state} onClose={close} />
        </div>
      ) : null}

      {openPanel === "participants" ? (
        <section
          className={`mt-2 flex max-h-[min(31rem,calc(100dvh-8rem))] w-[min(22rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border p-3 ${PT_GLASS_SURFACE_STRONG}`}
          aria-label={LABELS.coveExplore}
        >
          <div className="grid min-h-0 grid-cols-2 gap-1.5 overflow-y-auto pr-1">
            {participants.map((participant) => {
              const active = participant.id === activeParticipantId;
              return (
                <button
                  key={participant.id}
                  type="button"
                  className={`flex min-h-11 items-center gap-2 rounded-[9px] border px-2.5 py-2 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200/60 ${
                    active
                      ? "border-emerald-800/30 bg-emerald-900/10 text-emerald-950 dark:border-emerald-200/60 dark:bg-emerald-100/[0.15] dark:text-white"
                      : "border-transparent bg-emerald-950/[0.035] text-emerald-950/75 hover:border-emerald-900/[0.15] hover:bg-emerald-950/[0.08] hover:text-emerald-950 dark:bg-white/[0.035] dark:text-emerald-50/80 dark:hover:border-emerald-100/20 dark:hover:bg-white/[0.08] dark:hover:text-white"
                  }`}
                  onPointerEnter={() => onParticipantPreview(participant.id)}
                  onPointerLeave={() => onParticipantPreview(null)}
                  onFocus={() => onParticipantPreview(participant.id)}
                  onBlur={() => onParticipantPreview(null)}
                  onClick={(event) => {
                    event.stopPropagation();
                    onParticipantPreview(null);
                    onParticipantSelect(participant.id);
                    setOpenPanel(null);
                  }}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${
                      active
                        ? "border-emerald-800/40 bg-emerald-900/10 dark:border-emerald-100/40 dark:bg-emerald-100/[0.15]"
                        : "border-emerald-950/[0.15] bg-white/[0.35] dark:border-emerald-100/[0.15] dark:bg-black/[0.15]"
                    }`}
                    aria-hidden="true"
                  >
                    <i
                      className={`fa-solid ${
                        participant.id === "pond" ? "fa-droplet" : "fa-leaf"
                      } text-[0.68rem] text-emerald-800/75 dark:text-emerald-100/75`}
                    />
                  </span>
                  <span className="min-w-0 truncate">
                    {participant.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
