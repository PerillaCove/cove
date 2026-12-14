import { describe, expect, it } from "vitest";
import {
  COW_PARTS,
  COW_TINTS,
  cowInstanceSlot,
  cowPaintColor,
  type CowPrimitive,
} from "./cowRig";

const PRIMITIVES: CowPrimitive[] = ["sphere", "cylinder", "cone"];

describe("cow rig", () => {
  it("lists every part once, drawn as one of three primitives", () => {
    const names = COW_PARTS.map((part) => part.name);
    expect(new Set(names).size).toBe(names.length);
    for (const part of COW_PARTS) expect(PRIMITIVES).toContain(part.primitive);
  });

  it("gives each part a dense slot among its primitive's instances", () => {
    for (const primitive of PRIMITIVES) {
      const slots = COW_PARTS.filter((part) => part.primitive === primitive)
        .map((part) => cowInstanceSlot(part.name))
        .sort((a, b) => a - b);
      expect(slots).toEqual(slots.map((_, i) => i));
    }
  });

  it("paints every part in every tint", () => {
    for (const tint of Object.keys(COW_TINTS) as (keyof typeof COW_TINTS)[]) {
      for (const part of COW_PARTS) {
        expect(cowPaintColor(tint, part.paint)).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
    expect(cowPaintColor("black", "hide")).not.toBe(
      cowPaintColor("white", "hide"),
    );
  });
});
