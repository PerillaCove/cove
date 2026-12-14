import type { FruitParams } from "./fruit";
import type { LeafSystemSpec } from "./leafSystem";
import type { Skeleton } from "./skeleton";

/** Plain authored data; resource creation belongs to the renderer. */
export type LeafShape =
  | {
      kind: "blade" | "pear";
      widths: readonly number[];
      droop: number;
      fold: number;
    }
  | {
      kind: "banana";
      seed: number;
      droop: number;
      fold: number;
      width: number;
    };

export interface LeafSurface {
  back: string;
  mix: number;
  roughness: number;
  flutter: number;
}

export interface FruitSurface {
  skin?: "durian" | "cacao" | "pear";
  roughness: number;
  flatShading: boolean;
  bellColor?: string;
}

export interface TreeAppearance {
  bark: string;
  leafShape: LeafShape;
  leafSurface: LeafSurface;
  fruitShape: "pear" | "durian" | "jackfruit" | "cacao" | "banana";
  fruitSurface: FruitSurface;
}

export interface TreeDefinition {
  buildSkeleton(seed: number): Skeleton;
  leaves: LeafSystemSpec;
  fruit: FruitParams;
  appearance: TreeAppearance;
  fruitColors(seed: number): { unripe: string; ripe: string };
}
