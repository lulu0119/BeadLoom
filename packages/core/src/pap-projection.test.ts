import { defaultPalette, type BeadColor } from "@beadloom/palettes";
import { describe, expect, it } from "vitest";

import { fitPatternDimensions, MAX_PATTERN_SIZE, projectImageToPattern, type RgbaImageData } from "./index";

function createRgbaImage(
  width: number,
  height: number,
  pixelColor: (x: number, y: number) => [number, number, number, number]
): RgbaImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue, alpha] = pixelColor(x, y);
      const offset = (y * width + x) * 4;
      data[offset] = red;
      data[offset + 1] = green;
      data[offset + 2] = blue;
      data[offset + 3] = alpha;
    }
  }
  return { width, height, data };
}

function labDistance(left: BeadColor, right: BeadColor): number {
  const dl = left.lab.lightness - right.lab.lightness;
  const da = left.lab.greenRed - right.lab.greenRed;
  const db = left.lab.blueYellow - right.lab.blueYellow;
  return Math.hypot(dl, da, db);
}

describe("fitPatternDimensions", () => {
  it("preserves aspect ratio for landscape, portrait, and square images", () => {
    expect(fitPatternDimensions(1922, 1170, 128)).toEqual({ width: 128, height: 78 });
    expect(fitPatternDimensions(600, 1200, 64)).toEqual({ width: 32, height: 64 });
    expect(fitPatternDimensions(548, 548, 96)).toEqual({ width: 96, height: 96 });
  });

  it("clamps dimensions to MAX_PATTERN_SIZE and rejects invalid inputs", () => {
    expect(fitPatternDimensions(1000, 500, MAX_PATTERN_SIZE + 100)).toEqual({
      width: MAX_PATTERN_SIZE,
      height: 128
    });
    expect(() => fitPatternDimensions(0, 100, 64)).toThrow();
    expect(() => fitPatternDimensions(100, 100, 0)).toThrow();
  });
});

describe("projectImageToPattern", () => {
  it("projects an image onto BeadLoom palette codes within maxColors and preserves small accents", () => {
    const image = createRgbaImage(64, 64, (x, y) => {
      if (x >= 28 && x < 36 && y >= 28 && y < 36) {
        return [230, 35, 130, 255];
      }
      if (x < 8 && y < 8) {
        return [20, 175, 165, 255];
      }
      if (y > 50) {
        return [30, 25, 45, 255];
      }
      return [250, 248, 245, 255];
    });

    const result = projectImageToPattern(image, {
      width: 16,
      height: 16,
      maxColors: 6,
      palette: defaultPalette,
      diversity: 0.6,
      minDeltaE: 4
    });

    const paletteCodes = new Set(defaultPalette.map((color) => color.code));
    expect(result.pattern.width).toBe(16);
    expect(result.pattern.height).toBe(16);
    expect(result.pattern.cells).toHaveLength(256);
    expect(result.selectedColors.length).toBeGreaterThanOrEqual(4);
    expect(result.selectedColors.length).toBeLessThanOrEqual(6);
    for (const cell of result.pattern.cells) {
      expect(cell).not.toBeNull();
      if (cell !== null) {
        expect(paletteCodes.has(cell)).toBe(true);
      }
    }

    const centerCode = result.pattern.cells[7 * 16 + 7];
    const cornerAccentCode = result.pattern.cells[0];
    const backgroundCode = result.pattern.cells[0 * 16 + 15];
    expect(centerCode).not.toBe(backgroundCode);
    expect(cornerAccentCode).not.toBe(backgroundCode);
    expect(centerCode).not.toBe(cornerAccentCode);
  });

  it("enforces minimum CIELAB separation between selected beads when distinct colors exist", () => {
    const image = createRgbaImage(64, 32, (x) => {
      if (x < 16) {
        return [255, 255, 255, 255];
      }
      if (x < 32) {
        return [251, 250, 248, 255];
      }
      if (x < 48) {
        return [40, 120, 220, 255];
      }
      return [220, 60, 50, 255];
    });

    const result = projectImageToPattern(image, {
      width: 32,
      height: 16,
      maxColors: 4,
      palette: defaultPalette,
      minDeltaE: 6
    });

    for (let i = 0; i < result.selectedColors.length; i += 1) {
      for (let j = i + 1; j < result.selectedColors.length; j += 1) {
        expect(labDistance(result.selectedColors[i], result.selectedColors[j])).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it("maps transparent pixels to null cells and handles fully transparent images", () => {
    const partial = createRgbaImage(8, 8, (x) => (x < 4 ? [240, 50, 50, 255] : [0, 0, 0, 0]));
    const partialResult = projectImageToPattern(partial, {
      width: 4,
      height: 4,
      maxColors: 4,
      palette: defaultPalette
    });

    expect(partialResult.pattern.cells[0]).not.toBeNull();
    expect(partialResult.pattern.cells[3]).toBeNull();
    expect(partialResult.pattern.legend?.reduce((sum, item) => sum + item.count, 0)).toBe(8);

    const empty = createRgbaImage(4, 4, () => [0, 0, 0, 0]);
    const emptyResult = projectImageToPattern(empty, {
      width: 4,
      height: 4,
      maxColors: 4,
      palette: defaultPalette
    });

    expect(emptyResult.pattern.cells.every((cell) => cell === null)).toBe(true);
    expect(emptyResult.pattern.legend).toEqual([]);
    expect(emptyResult.selectedColors).toEqual([]);
  });

  it("validates boundary arguments", () => {
    const tiny = createRgbaImage(2, 2, () => [100, 100, 100, 255]);
    expect(() =>
      projectImageToPattern(tiny, {
        width: 0,
        height: 2,
        maxColors: 4,
        palette: defaultPalette
      })
    ).toThrow();
    expect(() =>
      projectImageToPattern(tiny, {
        width: 2,
        height: 2,
        maxColors: 4,
        palette: []
      })
    ).toThrow();
    expect(() =>
      projectImageToPattern(
        { width: 4, height: 4, data: new Uint8ClampedArray(4) },
        { width: 2, height: 2, maxColors: 4, palette: defaultPalette }
      )
    ).toThrow();
  });
});
