import readme from "../../README.md?raw";
import ElementGlyph from "./ElementGlyph";
import { useId, useState } from "react";
import Disclosure from "../Disclosure";
import ExchangeGlyph from "./ExchangeGlyph";
import { LABELS } from "../labels";
import type { CoveIntegrationState } from "./simulation";
import { type ElementId } from "./math";
import {
  ELEMENT_DISPLAY_ORDER,
  ELEMENT_PRESENTATION,
  TURNOVER_PRESENTATION,
  elementStyle,
  turnoverPercentages,
} from "./presentation";
import { PT_GLASS_SURFACE_STRONG, PT_ICON_BUTTON } from "../uiClasses";
import { useReducedMotionPref } from "../scene3d/motion";

// The opening paragraph is shared with the project introduction.
const description = readme.split(/\r?\n\r?\n/, 2)[1];

/** Moving SVG groups are sampled by CoveControls on the scene's frame. */
export function IntegrationGlyph({ state }: { state: CoveIntegrationState }) {
  const reduced = useReducedMotionPref();
  return (
    <svg viewBox="0 0 44 44" className="h-9 w-9" aria-hidden="true">
      <circle
        cx="22"
        cy="22"
        r="15"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.16"
        strokeWidth="1.5"
      />
      <g>
        <path
          d="M 9 14 A 15 15 0 0 1 35 14 M 35 30 A 15 15 0 0 1 9 30"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="m 30 14 5 0 0 -5 M 14 30 l -5 0 0 5"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
      {!reduced && (
        <g data-turnover="total" data-center="22">
          <circle cx="22" cy="7" r="2.3" fill="currentColor" />
        </g>
      )}
      <circle
        cx="22"
        cy="22"
        r={2 + state.total.integration * 2}
        fill="currentColor"
        opacity="0.7"
      />
    </svg>
  );
}

function ElementLoop({ integration }: { integration: number }) {
  const reduced = useReducedMotionPref();
  const positions = [
    [50, 12],
    [88, 50],
    [50, 88],
    [12, 50],
  ];
  return (
    <div
      className="relative h-40 w-40 shrink-0"
      role="img"
      aria-label={`${Math.round(integration * 100)} percent integrated. Fire, Earth, Water, Air, returning to Fire`}
    >
      <svg
        viewBox="0 0 100 100"
        className="absolute inset-0 h-full w-full"
        aria-hidden="true"
      >
        {ELEMENT_DISPLAY_ORDER.map((element, index) => (
          <g
            key={element}
            transform={`rotate(${index * 90} 50 50)`}
            fill="none"
            stroke="currentColor"
            strokeOpacity="0.45"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M 66 16 A 38 38 0 0 1 84 34 m -5 -2 5 2 1 -5" />
          </g>
        ))}
        {!reduced && (
          <g data-turnover="total" data-center="50">
            <circle
              cx="50"
              cy="24"
              r="1.8"
              fill="currentColor"
              opacity="0.65"
            />
          </g>
        )}
      </svg>
      {ELEMENT_DISPLAY_ORDER.map((element, index) => (
        <span
          key={element}
          className="absolute -translate-x-1/2 -translate-y-1/2 text-xl"
          style={{
            left: `${positions[index][0]}%`,
            top: `${positions[index][1]}%`,
          }}
        >
          <ElementGlyph element={element} />
        </span>
      ))}
    </div>
  );
}

function ElementRing({
  element,
  integration,
}: {
  element: ElementId;
  integration: number;
}) {
  const reduced = useReducedMotionPref();
  return (
    <svg
      viewBox="0 0 32 32"
      className="pt-element h-8 w-8"
      style={elementStyle(element)}
      aria-hidden="true"
    >
      <circle
        cx="16"
        cy="16"
        r="11"
        fill="none"
        stroke="currentColor"
        strokeOpacity="0.18"
        strokeWidth="2"
      />
      <circle
        cx="16"
        cy="16"
        r="11"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        pathLength="1"
        strokeDasharray={`${integration} 1`}
        transform="rotate(-90 16 16)"
        strokeLinecap="round"
      />
      {!reduced && (
        <g data-turnover={element} data-center="16">
          <circle cx="16" cy="5" r="2.5" fill="currentColor" />
        </g>
      )}
    </svg>
  );
}

export default function IntegrationInstrument({
  state,
  onClose,
}: {
  state: CoveIntegrationState;
  onClose: () => void;
}) {
  const [expandedElement, setExpandedElement] = useState<ElementId | null>(
    null,
  );
  const id = useId();
  return (
    <section
      className={`w-full rounded-2xl border p-4 ${PT_GLASS_SURFACE_STRONG}`}
      aria-label={LABELS.coveIntegration}
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="pt-integration-title m-0 text-2xl font-medium">
          The Cove
        </h2>
        <button
          type="button"
          onClick={onClose}
          className={`flex h-11 w-11 items-center justify-center rounded-full border ${PT_ICON_BUTTON}`}
          aria-label="Close integration reading"
        >
          <i className="fa-solid fa-xmark" aria-hidden="true" />
        </button>
      </div>
      <p className="pt-cove-description">{description}</p>
      <a
        className="pt-integration-thought"
        href="https://perillacove.com/writing/portals-and-butterflies/#forged-in-fire"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="It is integration, not time, that turns the loop. Read Forged in Fire (opens in a new tab)"
      >
        It is integration, not time, that turns the loop.{" "}
        <span className="pt-integration-gateway" aria-hidden="true">
          ↗
        </span>
      </a>
      <div className="pt-integration-rule my-3 flex justify-center border-y py-3">
        <ElementLoop integration={state.total.integration} />
      </div>
      <div className="space-y-1">
        {ELEMENT_DISPLAY_ORDER.map((element) => {
          const presentation = ELEMENT_PRESENTATION[element];
          const expanded = expandedElement === element;
          const percentages = turnoverPercentages(state.elements[element]);
          return (
            <div
              key={element}
              className="pt-integration-element"
              data-muted={expandedElement !== null && !expanded}
            >
              <button
                type="button"
                className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                onClick={() => setExpandedElement(expanded ? null : element)}
                aria-expanded={expanded}
                aria-controls={`${id}-${element}`}
                aria-label={
                  percentages.harmony === null
                    ? presentation.label
                    : `${presentation.label}, ${percentages.harmony}% harmony`
                }
              >
                <ElementGlyph
                  element={element}
                  className="w-5 text-center text-xl"
                />
                <span className="flex-1 text-sm">{presentation.label}</span>
                <ElementRing
                  element={element}
                  integration={state.elements[element].integration}
                />
                <span className="ml-1 text-xs opacity-60" aria-hidden="true">
                  {expanded ? "−" : "+"}
                </span>
              </button>
              <Disclosure open={expanded} id={`${id}-${element}`}>
                <p className="pt-integration-definition pt-element-meaning">
                  {presentation.definition}
                </p>
                <dl
                  className="pt-turnover-balance pt-element"
                  style={elementStyle(element)}
                >
                  {TURNOVER_PRESENTATION.map(
                    ({ key, label, glyph, description }) => {
                      const percentage = percentages[key];
                      return (
                        <div key={key}>
                          <dt>
                            <ExchangeGlyph kind={glyph} />
                            {label}
                          </dt>
                          <dd>
                            {percentage === null ? (
                              <>
                                <span aria-hidden="true">—</span>
                                <span className="sr-only">Not applicable</span>
                              </>
                            ) : (
                              `${percentage}%`
                            )}
                          </dd>
                          <dd className="pt-turnover-description">
                            {description}
                          </dd>
                        </div>
                      );
                    },
                  )}
                </dl>
              </Disclosure>
            </div>
          );
        })}
      </div>
    </section>
  );
}
