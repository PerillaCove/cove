import { buildFruitSlots, type FruitParams } from "./fruit";
import { buildLeafSlots, prepareLeafInstances } from "./leaves";
import type { LeafSystemSpec } from "./leafSystem";
import { makeRng } from "./rng";
import { evaluateSkeleton, type Skeleton } from "./skeleton";

/** Canonical organs precede visual budgets and are shared with material return. */
export function buildTreeOrgans(
  skeleton: Skeleton,
  leaves: LeafSystemSpec,
  fruit: FruitParams,
) {
  const rng = makeRng(skeleton.seed);
  return {
    fruit: buildFruitSlots(skeleton, fruit, rng.fork(2)),
    leaves:
      leaves.kind === "slots"
        ? prepareLeafInstances(
            skeleton,
            evaluateSkeleton(skeleton),
            buildLeafSlots(skeleton, leaves.params, rng.fork(1)),
            leaves.params,
          )
        : [],
  };
}
