import { Vector3, type Object3D } from "three";
import { terrainHeight } from "../terrain";
import type { ExchangeView } from "../exchangePresentation";

/** Sample the authored feeding tip in the posed head's local bone axes. */
export function createForageContact(species: "hen" | "cow") {
  const hen = species === "hen";
  const tip = new Vector3();
  const rest = hen
    ? new Vector3(0, -0.202, 0.044)
    : new Vector3(0, -0.54, -0.22);
  let held = true;
  let nextCue = 0;
  return (
    head: Object3D,
    dip: number,
    time: number,
    emit: ExchangeView["forageContact"],
  ) => {
    if (dip < 0.88) held = false;
    if (held || dip < 0.94) return;
    head.localToWorld(tip.copy(rest));
    const y = terrainHeight(tip.x, tip.z);
    if (tip.y > y + (hen ? 0.025 : 0.035)) return;
    held = true;
    if (time < nextCue) return;
    nextCue = time + (hen ? 6 : 8);
    emit(tip.x, y, tip.z, hen ? 0.17 : 0.29);
  };
}
