import type { ElementId } from "./math";

export const speciesTraits = {
  durian: { capacity: { fire: 1, water: 0.72, air: 1, earth: 1 } },
  cacao: { capacity: { fire: 0.58, water: 0.72, air: 1, earth: 0.72 } },
  jackfruit: { capacity: { fire: 1, water: 0.72, air: 1, earth: 1 } },
  banana: { capacity: { fire: 1, water: 0.72, air: 1, earth: 0.72 } },
  cove_pear: { capacity: { fire: 1, water: 0.72, air: 0.62, earth: 0.72 } },
  cow: {
    capacity: { fire: 0.58, water: 0.72, earth: 0.68, air: 0.54 },
    manureRate: 0.34,
  },
  chicken: {
    capacity: { fire: 0.52, water: 0.46, earth: 0.78, air: 0.5 },
    manureRate: 0.28,
  },
  muscovy_duck: {
    capacity: { fire: 0.46, water: 0.82, earth: 0.65, air: 0.5 },
    manureRate: 0.24,
  },
  stingless_bee: {
    capacity: { fire: 0.42, water: 0.34, earth: 0.48, air: 0.82 },
  },
} as const satisfies Record<
  string,
  {
    capacity: Record<ElementId, number>;
    manureRate?: number;
  }
>;
