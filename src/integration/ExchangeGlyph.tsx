import type { ExchangeRole } from "./exchange";

/** Harmony joins the open offering and the filled receiver. */
export default function ExchangeGlyph({
  kind,
}: {
  kind: ExchangeRole | "matched";
}) {
  return (
    <svg
      className="pt-exchange-glyph"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      aria-hidden="true"
      focusable="false"
    >
      <circle
        cx="10"
        cy="10"
        r={kind === "matched" ? 7 : 4.4}
        fill={kind === "capacity" ? "currentColor" : "none"}
      />
      {kind === "matched" && (
        <circle cx="10" cy="10" r="3" fill="currentColor" stroke="none" />
      )}
    </svg>
  );
}
