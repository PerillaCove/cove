import type { Axis, AxisKind } from "./skeleton";

/** Parent-first insertion keeps skeleton identities stable through composition. */
export function createAxes() {
  const axes: Axis[] = [];
  const add = (axis: Omit<Axis, "id">): Axis => {
    const full = { ...axis, id: axes.length };
    axes.push(full);
    return full;
  };
  return { axes, add };
}

interface LateralForm {
  attachments: readonly number[];
  azimuth: number;
  elevation: number;
  sagPerMetre: number;
  length: number;
  radiusRatio: number;
  rings: number;
  sides: number;
}

/** Alternating lateral branches; a visitor adds each branch's twigs in place. */
export function addLaterals(
  add: ReturnType<typeof createAxes>["add"],
  parent: Axis,
  kind: AxisKind,
  form: LateralForm,
  visit?: (axis: Axis) => void,
) {
  form.attachments.forEach((fraction, index) => {
    const axis = add({
      parent: parent.id,
      kind,
      storey: parent.storey,
      attachAt: fraction * parent.maxLength,
      azimuth:
        parent.azimuth + (index % 2 === 0 ? form.azimuth : -form.azimuth),
      elevation: parent.elevation + form.elevation,
      sagPerMetre: form.sagPerMetre,
      maxLength: form.length,
      maxRadius: parent.maxRadius * form.radiusRatio,
      flatten: [1, 1],
      rings: form.rings,
      sides: form.sides,
    });
    visit?.(axis);
  });
}
