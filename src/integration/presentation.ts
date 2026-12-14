import type { CSSProperties } from "react";
import type { ElementId, TurnoverReading } from "./math";

export const ELEMENT_DISPLAY_ORDER = ["fire", "earth", "water", "air"] as const;

export const TURNOVER_PRESENTATION = [
  {
    key: "harmony",
    label: "Harmony",
    glyph: "matched",
    description: "How closely do giving and receiving align across the Cove?",
  },
  {
    key: "offeringReceived",
    label: "Emptied",
    glyph: "supply",
    description: "Of all that was offered, how much was received?",
  },
  {
    key: "capacityFilled",
    label: "Filled",
    glyph: "capacity",
    description: "Of all that could be received, how much actually was?",
  },
] as const;

export function turnoverPercentages(reading: TurnoverReading) {
  const receivedPercent = (available: number) =>
    available > 0 ? Math.round((reading.matched / available) * 100) : null;
  return {
    harmony: reading.active ? Math.round(reading.integration * 100) : null,
    offeringReceived: receivedPercent(reading.supply),
    capacityFilled: receivedPercent(reading.capacity),
  };
}

export const ELEMENT_PRESENTATION: Record<
  ElementId,
  {
    label: string;
    accent: string;
    glyph: string;
    ink: string;
    definition: string;
  }
> = {
  fire: {
    label: "Fire",
    accent: "#f5b85b",
    glyph: "pc-element-fire",
    ink: "#925009",
    definition: "Energy",
  },
  water: {
    label: "Water",
    accent: "#67d5dc",
    glyph: "pc-element-water",
    ink: "#126a74",
    definition: "Flow",
  },
  air: {
    label: "Air",
    accent: "#d5e7df",
    glyph: "pc-element-air",
    ink: "#32685f",
    definition: "Movement",
  },
  earth: {
    label: "Earth",
    accent: "#7bc889",
    glyph: "pc-element-earth",
    ink: "#2c733e",
    definition: "Structure",
  },
};

/** Continuous, threshold-free mismatch colour: ember through gold to leaf. */
export function integrationColor(integration: number): string {
  const value = Math.min(1, Math.max(0, integration));
  const hue = value < 0.5 ? 4 + value * 76 : 42 + (value - 0.5) * 206;
  return `hsl(${hue} 70% ${value < 0.5 ? 58 : 55}%)`;
}

export function elementStyle(element: ElementId): CSSProperties {
  const { accent, ink } = ELEMENT_PRESENTATION[element];
  return { "--element-accent": accent, "--element-ink": ink } as CSSProperties;
}
