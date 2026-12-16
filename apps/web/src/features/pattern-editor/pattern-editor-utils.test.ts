import { createBlankPattern } from "@beadloom/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  computeChangedCellsBounds,
  computeFitZoom,
  createCanvasLayout,
  drawPatternCanvas,
  shouldShowBeadCodes
} from "./pattern-editor-utils";
import { getCanvasCursorValue } from "./tool-cursors";

describe("drawPatternCanvas", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("backs the bitmap with the device pixel ratio so cells stay sharp", () => {
    vi.stubGlobal("devicePixelRatio", 2);
    const { canvas } = makeCanvas();
    const pattern = createBlankPattern(2, 2);
    const layout = createCanvasLayout(pattern, 1);
    drawPatternCanvas(canvas, pattern, new Map(), layout, null, null);

    expect(canvas.width).toBe(layout.width * 2);
    expect(canvas.height).toBe(layout.height * 2);
    expect(canvas.style.width).toBe(`${layout.width}px`);
    expect(canvas.style.height).toBe(`${layout.height}px`);
  });

  it("hides bead codes automatically when cells are small and shows them when zoomed in", () => {
    expect(shouldShowBeadCodes(12, "auto")).toBe(false);
    expect(shouldShowBeadCodes(20, "auto")).toBe(true);
    expect(shouldShowBeadCodes(12, "always")).toBe(true);
    expect(shouldShowBeadCodes(28, "never")).toBe(false);
  });

  it("fits large charts inside the viewport", () => {
    const zoom = computeFitZoom({ width: 80, height: 80 }, 720, 680);
    const layout = createCanvasLayout(createBlankPattern(80, 80), zoom);
    expect(layout.width).toBeLessThanOrEqual(720);
    expect(layout.height).toBeLessThanOrEqual(680);
  });

  it("computes the bounding box of cells changed by an edit", () => {
    const before = createBlankPattern(10, 10);
    const after = createBlankPattern(10, 10);
    after.cells[2 * 10 + 3] = "F4";
    after.cells[5 * 10 + 7] = "B8";

    expect(computeChangedCellsBounds(before, after)).toEqual({
      minColumn: 3,
      maxColumn: 7,
      minRow: 2,
      maxRow: 5,
      count: 2
    });
  });

  it("builds distinct SVG cursors for each tool and reflects active color and panning state", () => {
    const pencilRed = getCanvasCursorValue("pencil", { colorHex: "#FC283C" });
    const pencilGreen = getCanvasCursorValue("pencil", { colorHex: "#1C9C4F" });
    const eraser = getCanvasCursorValue("eraser");
    const eyedropper = getCanvasCursorValue("eyedropper");
    const bucket = getCanvasCursorValue("paintBucket", { colorHex: "#FC283C" });
    const line = getCanvasCursorValue("line", { colorHex: "#FC283C" });
    const hand = getCanvasCursorValue("hand", { panning: false });
    const handDragging = getCanvasCursorValue("hand", { panning: true });

    const distinct = new Set([pencilRed, pencilGreen, eraser, eyedropper, bucket, line, hand, handDragging]);
    expect(distinct.size).toBe(8);
    expect(pencilRed).toContain("4 24, crosshair");
    expect(hand).toContain("14 14, grab");
    expect(handDragging).toContain("14 14, grabbing");
  });
});

function makeCanvas(): { canvas: HTMLCanvasElement } {
  const canvas = document.createElement("canvas");
  const context = {
    clearRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fillText: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    setLineDash: vi.fn(),
    setTransform: vi.fn(),
    fillStyle: "",
    strokeStyle: "",
    font: "",
    globalAlpha: 1,
    lineWidth: 1,
    imageSmoothingEnabled: true,
    textAlign: "start",
    textBaseline: "alphabetic"
  };
  Object.defineProperty(canvas, "getContext", {
    configurable: true,
    value: vi.fn((id: string) => (id === "2d" ? context : null))
  });
  return { canvas };
}
