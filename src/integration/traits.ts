export const speciesTraits = {
  durian: {
    light: ["full_sun"],
    humidity: ["humid_air", "saturated_air"],
    water: "medium",
    nutrients: "high",
  },
  cacao: {
    light: ["filtered_light"],
    humidity: ["humid_air", "saturated_air"],
    water: "medium",
    nutrients: "medium",
  },
  jackfruit: {
    light: ["full_sun"],
    humidity: ["humid_air", "saturated_air"],
    water: "medium",
    nutrients: "high",
  },
  banana: {
    light: ["full_sun", "partial_sun"],
    humidity: ["humid_air", "saturated_air"],
    water: "medium",
    nutrients: "medium",
  },
  peanut: {
    light: ["full_sun"],
    humidity: ["moderate_humidity"],
    water: "medium",
    nutrients: "low",
  },
  cove_pear: {
    light: ["full_sun"],
    humidity: ["moderate_humidity"],
    water: "medium",
    nutrients: "medium",
  },
  sweet_potato__purple: {
    light: ["full_sun"],
    humidity: ["moderate_humidity", "humid_air"],
    water: "medium",
    nutrients: "medium",
  },
  taro: {
    light: ["partial_sun", "filtered_light"],
    humidity: ["moderate_humidity"],
    water: "medium",
    nutrients: "medium",
  },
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
} as const;
