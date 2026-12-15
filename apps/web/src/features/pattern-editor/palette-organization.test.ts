import { defaultPalette } from "@beadloom/palettes";
import { describe, expect, it } from "vitest";
import { filterPaletteByQuery, groupPaletteByHue } from "./palette-organization";

describe("palette organization", () => {
  it("places every palette color into exactly one hue group", () => {
    const groups = groupPaletteByHue(defaultPalette);
    const total = groups.reduce((sum, group) => sum + group.colors.length, 0);

    expect(groups.length).toBeGreaterThanOrEqual(6);
    expect(total).toBe(defaultPalette.length);
  });

  it("filters palette colors case-insensitively by code", () => {
    const matches = filterPaletteByQuery(defaultPalette, "f4");
    expect(matches.some((color) => color.code === "F4")).toBe(true);
    expect(matches.every((color) => color.code.toLowerCase().includes("f4"))).toBe(true);
  });
});
