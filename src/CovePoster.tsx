import { LABELS } from "./labels";
import { PT_SCENE_CONTROL } from "./uiClasses";

export type CovePosterState = "preview" | "loading" | "ready" | "unavailable";

/** Light enough for the static article and every lazy-scene fallback. */
export default function CovePoster({
  src,
  srcSet,
  sizes,
  width,
  height,
  alt = "",
  state = "preview",
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  width?: number;
  height?: number;
  alt?: string;
  state?: CovePosterState;
}) {
  const ready = state === "ready";
  const label =
    state === "preview"
      ? LABELS.covePreview
      : state === "unavailable"
        ? LABELS.coveUnavailable
        : LABELS.coveLoading;

  // Base presentation travels with frozen article HTML, whose stylesheet
  // predates the live reader. The cove stylesheet owns motion and glass.
  return (
    <span
      className="pt-cove-poster"
      data-state={state}
      aria-hidden={ready || undefined}
      style={{
        position: "absolute",
        inset: 0,
        display: "block",
        pointerEvents: "none",
      }}
    >
      {src ? (
        <img
          src={src}
          srcSet={srcSet}
          sizes={sizes}
          width={width}
          height={height}
          alt={alt}
          decoding="async"
          draggable={false}
          style={{
            display: "block",
            width: "100%",
            height: "100%",
            objectFit: "cover",
            opacity: ready ? 0 : 1,
          }}
        />
      ) : null}
      <span
        className={`pt-cove-cue ${PT_SCENE_CONTROL}`}
        role={
          state === "loading" || state === "unavailable" ? "status" : undefined
        }
        aria-atomic={
          state === "loading" || state === "unavailable" ? true : undefined
        }
        style={{
          position: "absolute",
          bottom:
            "var(--cove-cue-bottom, calc(16px + env(safe-area-inset-bottom, 0px)))",
          left: "50%",
          transform: "translate(-50%, var(--cove-cue-shift, 0%))",
          pointerEvents: "none",
          cursor: "default",
          whiteSpace: "nowrap",
          opacity: ready ? 0 : 1,
        }}
      >
        <svg
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeLinejoin="round"
          aria-hidden="true"
          focusable="false"
        >
          <path
            className="pt-cove-highlight"
            d="m12 2 8.5 5-8.5 5-8.5-5Z"
            fill="currentColor"
            fillOpacity=".14"
            stroke="none"
          />
          <path d="m12 2 8.5 5v10L12 22l-8.5-5V7Z M3.5 7l8.5 5 8.5-5 M12 12v10" />
        </svg>
        <span>{label}</span>
      </span>
    </span>
  );
}
