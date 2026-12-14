import { Color } from "three";
import type { ElementId } from "../integration/math";
import { LOGO_CORAL, LOGO_SKY } from "./logoColors";

const coral = new Color(LOGO_CORAL);
const sky = new Color(LOGO_SKY);
export const ELEMENT_COLORS = {
  fire: coral,
  earth: coral.clone().lerp(sky, 0.28),
  air: sky.clone().lerp(coral, 0.24),
  water: sky,
} satisfies Record<ElementId, Color>;

export interface Reception {
  element: ElementId;
  strength: number;
}
export type Receptions = Map<string, Reception>;

export function receiveAppearance(
  receptions: Receptions,
  key: string | null,
  element: ElementId,
  strength: number,
) {
  if (!key || strength <= 0) return;
  const current = receptions.get(key);
  if (!current) receptions.set(key, { element, strength });
  else if (strength > current.strength) {
    current.element = element;
    current.strength = strength;
  }
}

export function tintReceptionColor(color: Color, reception?: Reception) {
  if (reception?.strength)
    color.lerp(ELEMENT_COLORS[reception.element], reception.strength);
  return color;
}

/** Tint instance colors, never shared materials or the organ's earned size. */
export function tintReception(
  colors: Float32Array,
  offset: number,
  count: number,
  reception?: Reception,
) {
  if (!reception?.strength) return;
  const color = ELEMENT_COLORS[reception.element];
  const t = reception.strength;
  for (let i = offset; i < offset + count * 3; i += 3) {
    colors[i] += (color.r - colors[i]) * t;
    colors[i + 1] += (color.g - colors[i + 1]) * t;
    colors[i + 2] += (color.b - colors[i + 2]) * t;
  }
}
