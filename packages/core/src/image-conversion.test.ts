import { describe, expect, it } from "vitest";
import { defaultPalette, type BeadColor } from "@beadloom/palettes";
import { convertImageToPattern, MAX_PATTERN_SIZE, type ImageConversionOptions } from "./index";

const [light, orange] = defaultPalette;
const dark = defaultPalette.reduce((a, b) => a.lab.lightness < b.lab.lightness ? a : b);
const near = defaultPalette.find((color) =>
  color !== light && Math.hypot(
    color.lab.lightness - light.lab.lightness,
    color.lab.greenRed - light.lab.greenRed,
    color.lab.blueYellow - light.lab.blueYellow
  ) < 18
)!;

function convert(pixels: (BeadColor | null)[], width: number, options: Partial<ImageConversionOptions> = {}) {
  const height = pixels.length / width;
  const data = new Uint8ClampedArray(pixels.flatMap((color) => color === null
    ? [0, 0, 0, 0]
    : [color.rgb.red, color.rgb.green, color.rgb.blue, 255]));
  return convertImageToPattern({ data, width, height }, {
    width, height, mode: "pixel", maxColors: null, removeBackground: false, denoise: 0, ...options
  });
}

describe("local image conversion", () => {
  it("keeps transparent cells empty, uses real codes and starts with no edits", () => {
    const pattern = convert([orange, null], 2, { width: 4 });
    expect(pattern.cells).toEqual([orange.code, orange.code, null, null]);
    expect(pattern.legend).toEqual([{ code: orange.code, count: 2 }]);
    expect(pattern.history).toBeUndefined();
  });

  it("samples centers, dominant colors or area-weighted averages", () => {
    const pixels = [light, dark, light];
    expect(convert(pixels, 3, { width: 1 }).cells).toEqual([dark.code]);
    expect(convert(pixels, 3, { width: 1, mode: "illustration" }).cells).toEqual([light.code]);
    const photo = convert(pixels, 3, { width: 1, mode: "photo" });
    expect([light.code, dark.code, null]).not.toContain(photo.cells[0]);
    expect(convert([null, orange, orange], 3, { width: 1, mode: "photo" }).cells).toEqual([orange.code]);
  });

  it("limits colors deterministically without filling transparent cells", () => {
    const pixels = [...defaultPalette.slice(0, 40), null];
    const pattern = convert(pixels, 41, { maxColors: 4 });
    expect(pattern.legend).toHaveLength(4);
    expect(pattern.cells.at(-1)).toBeNull();
    expect(pattern).toEqual(convert(pixels, 41, { maxColors: 4 }));
    expect(convert([null], 1, { maxColors: 2, removeBackground: true }).legend).toEqual([]);
  });

  it("removes only connected background before applying the color budget", () => {
    const pattern = convert([
      light, light, light, light, light,
      light, dark, dark, dark, light,
      light, dark, light, dark, light,
      light, dark, dark, dark, light,
      light, light, light, light, light
    ], 5, { removeBackground: true, maxColors: 2 });
    expect(pattern.cells[0]).toBeNull();
    expect(pattern.cells[12]).toBe(light.code);
    expect(pattern.cells.filter(Boolean)).toHaveLength(9);
  });

  it("smooths isolated close shades but protects contrasting details", () => {
    const center = (color: BeadColor, denoise: number) => convert([
      light, light, light, light, color, light, light, light, light
    ], 3, { denoise }).cells[4];
    expect(center(near, 0)).toBe(near.code);
    expect(center(near, 100)).toBe(light.code);
    expect(center(dark, 100)).toBe(dark.code);
  });

  it("rejects invalid grids, buffers and color budgets", () => {
    expect(() => convert([light], 1, { width: MAX_PATTERN_SIZE + 1 })).toThrow();
    expect(() => convert([light], 2)).toThrow();
    expect(() => convert([light], 1, { maxColors: 0 })).toThrow();
  });
});
