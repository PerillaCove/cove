/**
 * The cow as a rig: 29 parts drawn as three instanced primitives, one per
 * shape, so a cow costs three draw calls. The component poses an
 * invisible node per part and copies each node's matrix into its
 * primitive's instance slot every frame; the paint is per instance. Pure.
 */
export type CowPrimitive = "sphere" | "cylinder" | "cone";
export type CowPaint = "hide" | "accent" | "muzzle" | "dark" | "udder" | "horn";
export type CowTint = keyof typeof COW_TINTS;

export const COW_LEGS = [
  "frontLeft",
  "frontRight",
  "backLeft",
  "backRight",
] as const;
export type CowLeg = (typeof COW_LEGS)[number];

export type CowPartName =
  | "chest"
  | "belly"
  | "hip"
  | "topline"
  | "dewlap"
  | "udder"
  | "neck"
  | "skull"
  | "muzzle"
  | "eyeLeft"
  | "eyeRight"
  | "earLeft"
  | "earRight"
  | "hornLeft"
  | "hornRight"
  | "tail"
  | "tuft"
  | `${CowLeg}Upper`
  | `${CowLeg}Lower`
  | `${CowLeg}Hoof`;

export interface CowPart {
  name: CowPartName;
  primitive: CowPrimitive;
  paint: CowPaint;
}

const part = (
  name: CowPartName,
  primitive: CowPrimitive,
  paint: CowPaint,
): CowPart => ({ name, primitive, paint });

export const COW_PARTS: readonly CowPart[] = [
  part("chest", "sphere", "hide"),
  part("belly", "sphere", "hide"),
  part("hip", "sphere", "hide"),
  part("topline", "sphere", "hide"),
  part("dewlap", "sphere", "hide"),
  part("udder", "sphere", "udder"),
  part("neck", "cylinder", "hide"),
  part("skull", "sphere", "hide"),
  part("muzzle", "sphere", "muzzle"),
  part("eyeLeft", "sphere", "dark"),
  part("eyeRight", "sphere", "dark"),
  part("earLeft", "sphere", "accent"),
  part("earRight", "sphere", "accent"),
  part("hornLeft", "cone", "horn"),
  part("hornRight", "cone", "horn"),
  ...COW_LEGS.flatMap((leg) => [
    part(`${leg}Upper`, "cylinder", "hide"),
    part(`${leg}Lower`, "cylinder", "hide"),
    part(`${leg}Hoof`, "cylinder", "dark"),
  ]),
  part("tail", "cylinder", "hide"),
  part("tuft", "sphere", "accent"),
];

export const COW_TINTS = {
  white: { hide: "#f3efe1", accent: "#d1c4ab", muzzle: "#ac867d" },
  spotted: { hide: "#ece7d9", accent: "#383432", muzzle: "#826c66" },
  black: { hide: "#363535", accent: "#252527", muzzle: "#544944" },
} as const;

const SHARED_PAINT: Record<"dark" | "udder" | "horn", string> = {
  dark: "#3c322a",
  udder: "#e8b5a8",
  horn: "#d8cdb2",
};

export const cowPaintColor = (
  tint: CowTint,
  paint: CowPaint,
  part?: CowPartName,
): string =>
  tint === "spotted" &&
  (part === "hip" || part === "neck" || part === "frontLeftUpper")
    ? COW_TINTS.spotted.accent
    : paint === "dark" || paint === "udder" || paint === "horn"
      ? SHARED_PAINT[paint]
      : COW_TINTS[tint][paint];

const SLOTS = (() => {
  const next: Record<CowPrimitive, number> = {
    sphere: 0,
    cylinder: 0,
    cone: 0,
  };
  const slots = {} as Record<CowPartName, number>;
  for (const entry of COW_PARTS) {
    slots[entry.name] = next[entry.primitive];
    next[entry.primitive] += 1;
  }
  return slots;
})();

/** A part's index among the instances of its primitive. */
export const cowInstanceSlot = (name: CowPartName): number => SLOTS[name];

export const cowPartCount = (primitive: CowPrimitive): number =>
  COW_PARTS.filter((entry) => entry.primitive === primitive).length;
