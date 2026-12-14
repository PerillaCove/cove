import { COVE, shingleFan, shoreDistance } from "./coast";
import { smoothstep } from "./species/curves";

/**
 * The seabed, beach and wooded headlands form one continuous height field.
 * Every rooted form and ground animal samples this same surface.
 */
export function terrainHeight(x: number, z: number): number {
  const distance = shoreDistance(x, z);
  if (distance < 0) return COVE.waterLevel + Math.max(-5, distance * 0.38);

  const rolling =
    Math.sin(x * 0.12 + 1.7) * Math.cos(z * 0.1 + 0.4) * 0.32 +
    Math.sin(x * 0.05 - 0.6) * Math.cos(z * 0.07 + 1.1) * 0.22;

  // A joint cuts across the west ridge. On the east bank the same waterline
  // meets a long apron of shingle before the wooded headland rises behind it.
  const joint = Math.exp(-(((z + 23 - x * 0.31) / 2.2) ** 2));
  const west =
    (8.5 - 3.1 * joint) *
    Math.exp(-(((x + 6) / 12) ** 2 + ((z + 25) / 15) ** 2));
  const east = 7.4 * Math.exp(-(((x - 26) / 12) ** 2 + ((z + 31) / 14) ** 2));
  const gravel = shingleFan(x, z);
  // The same dipping beds appear twice along the channel, broken by gullies.
  const seam = z + 0.42 * x + 0.7 * Math.sin(x * 0.8);
  const strata = 0.68 * Math.sin(seam * 0.76) + 0.32 * Math.sin(seam * 1.93);
  const headland = smoothstep(15, 25, -z);
  const shoulder = Math.exp(-(((x - 22) / 9) ** 2 + ((z + 39) / 7) ** 2));
  const scarp = smoothstep(0, 4.4, distance);
  const apron = smoothstep(0, 5.3 + 5.5 * gravel, distance);
  return (
    COVE.waterLevel +
    Math.min(distance * 0.2, 1.8) +
    scarp *
      (west + headland * (west * 0.17 * strata + shoulder * (3.6 + strata))) +
    apron * (east * (1 - 0.78 * gravel) + rolling + 0.35)
  );
}
