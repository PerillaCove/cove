import { PEAR_DEFINITION } from "./pear";
import { BANANA_DEFINITION } from "./banana";
import { CACAO_DEFINITION } from "./cacao";
import { DURIAN_DEFINITION } from "./durian";
import { JACKFRUIT_DEFINITION } from "./jackfruit";
import type { SpeciesId } from "./skeleton";
import type { TreeDefinition } from "./treeDefinition";

export const TREE_DEFINITIONS = {
  cove_pear: PEAR_DEFINITION,
  banana: BANANA_DEFINITION,
  cacao: CACAO_DEFINITION,
  durian: DURIAN_DEFINITION,
  jackfruit: JACKFRUIT_DEFINITION,
} satisfies Record<SpeciesId, TreeDefinition>;
