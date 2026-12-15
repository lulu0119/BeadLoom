import { readableTextHexOnBackgroundHex, type PatternDocument, type PatternPoint } from "@beadloom/core";

export type BeadCodeMode = "auto" | "always" | "never";

export type CanvasLayout = {
  cellSize: number;
  headerSize: number;
  width: number;
  height: number;
};

export type CellBounds = {
  minColumn: number;
  maxColumn: number;
  minRow: number;
  maxRow: number;
  count: number;
};

export const CHART_ZOOM_STEPS: readonly number[] = [0.25, 0.5, 0.75, 1, 1.5, 2, 3];
const BASE_CELL_SIZE = 28;
const MIN_CELL_SIZE = 4;
const MIN_ZOOM = 0.2;
const MAX_ZOOM = 4;
const AUTO_BEAD_CODE_MIN_CELL_PX = 20;
const CANVAS_MONO_FONT = 'ui-monospace, "SFMono-Regular", Menlo, monospace';

export function readThemeColor(cssVariable: `--${string}`, fallback = "transparent"): string {
  if (typeof document === "undefined") {
    return fallback;
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue(cssVariable).trim();
  return value === "" ? fallback : value;
}

export function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(value * 100) / 100));
}

export function snapZoomToChartStep(value: number): number {
  const clamped = clampZoom(value);
  let closest = CHART_ZOOM_STEPS[0]!;
  let closestDiff = Math.abs(clamped - closest);
  for (const step of CHART_ZOOM_STEPS) {
    const diff = Math.abs(clamped - step);
    if (diff < closestDiff) {
      closestDiff = diff;
      closest = step;
    }
  }
  return closest;
}

export function stepChartZoom(current: number, direction: -1 | 1): number {
  const normalized = snapZoomToChartStep(current);
  const index = CHART_ZOOM_STEPS.indexOf(normalized);
  const safeIndex = index === -1 ? 0 : index;
  const nextIndex = safeIndex + direction;
  if (nextIndex < 0 || nextIndex >= CHART_ZOOM_STEPS.length) {
    return normalized;
  }
  return CHART_ZOOM_STEPS[nextIndex]!;
}

export function computeFitZoom(
  pattern: Pick<PatternDocument, "width" | "height">,
  viewportWidth: number,
  viewportHeight: number,
  paddingX = 72,
  paddingY = 128
): number {
  const availableWidth = Math.max(120, viewportWidth - paddingX);
  const availableHeight = Math.max(120, viewportHeight - paddingY);
  const rulerEstimate = 20;
  const cellWidth = (availableWidth - rulerEstimate) / pattern.width;
  const cellHeight = (availableHeight - rulerEstimate) / pattern.height;
  const rawZoom = Math.min(cellWidth, cellHeight) / BASE_CELL_SIZE;
  return clampZoom(Math.min(1.5, rawZoom));
}

export function shouldShowBeadCodes(cellSize: number, mode: BeadCodeMode): boolean {
  if (mode === "always") {
    return true;
  }
  if (mode === "never") {
    return false;
  }
  return cellSize >= AUTO_BEAD_CODE_MIN_CELL_PX;
}

export function createCanvasLayout(pattern: PatternDocument, zoom: number): CanvasLayout {
  const cellSize = Math.max(MIN_CELL_SIZE, Math.round(BASE_CELL_SIZE * zoom));
  const headerSize = cellSize >= 10 ? 20 : 16;
  return {
    cellSize,
    headerSize,
    width: pattern.width * cellSize + headerSize,
    height: pattern.height * cellSize + headerSize
  };
}

export function canvasPointToPatternPoint(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
  pattern: PatternDocument,
  layout: CanvasLayout
): PatternPoint | null {
  const rect = canvas.getBoundingClientRect();
  const column = Math.floor((clientX - rect.left - layout.headerSize) / layout.cellSize);
  const row = Math.floor((clientY - rect.top - layout.headerSize) / layout.cellSize);
  if (column < 0 || row < 0 || column >= pattern.width || row >= pattern.height) {
    return null;
  }
  return { column, row };
}

export function computeChangedCellsBounds(before: PatternDocument, after: PatternDocument): CellBounds | null {
  if (before.width !== after.width || before.height !== after.height) {
    return null;
  }
  let minColumn = after.width;
  let maxColumn = -1;
  let minRow = after.height;
  let maxRow = -1;
  let count = 0;

  for (let row = 0; row < after.height; row += 1) {
    for (let column = 0; column < after.width; column += 1) {
      const index = row * after.width + column;
      if (before.cells[index] !== after.cells[index]) {
        count += 1;
        if (column < minColumn) minColumn = column;
        if (column > maxColumn) maxColumn = column;
        if (row < minRow) minRow = row;
        if (row > maxRow) maxRow = row;
      }
    }
  }

  if (count === 0) {
    return null;
  }
  return { minColumn, maxColumn, minRow, maxRow, count };
}

function pointCenter(point: PatternPoint, layout: CanvasLayout): { x: number; y: number } {
  return {
    x: layout.headerSize + point.column * layout.cellSize + layout.cellSize / 2,
    y: layout.headerSize + point.row * layout.cellSize + layout.cellSize / 2
  };
}

function devicePixelRatioScale(): number {
  if (typeof window === "undefined") {
    return 1;
  }
  const ratio = window.devicePixelRatio;
  if (typeof ratio !== "number" || !Number.isFinite(ratio) || ratio < 1) {
    return 1;
  }
  return ratio;
}

function syncCanvasBitmap(canvas: HTMLCanvasElement, layout: CanvasLayout, ratio: number): void {
  const pixelWidth = Math.round(layout.width * ratio);
  const pixelHeight = Math.round(layout.height * ratio);
  if (canvas.width !== pixelWidth) {
    canvas.width = pixelWidth;
  }
  if (canvas.height !== pixelHeight) {
    canvas.height = pixelHeight;
  }
  canvas.style.width = `${layout.width}px`;
  canvas.style.height = `${layout.height}px`;
}

export function drawPatternCanvas(
  canvas: HTMLCanvasElement,
  pattern: PatternDocument,
  paletteByCode: Map<string, { hex: string }>,
  layout: CanvasLayout,
  lineStartPoint: PatternPoint | null,
  linePreviewPoint: PatternPoint | null,
  beadCodeMode: BeadCodeMode = "auto"
): void {
  const context = canvas.getContext("2d");
  if (context === null) {
    return;
  }

  const ratio = devicePixelRatioScale();
  syncCanvasBitmap(canvas, layout, ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.imageSmoothingEnabled = false;

  const surfaceColor = readThemeColor("--surface", "#ffffff");
  const mutedTextColor = readThemeColor("--subtle-foreground", "#a3a3a3");
  const minorGridColor = readThemeColor("--canvas-grid-minor", "rgba(0,0,0,0.07)");
  const midGridColor = readThemeColor("--canvas-grid-mid", "rgba(0,0,0,0.15)");
  const majorGridColor = readThemeColor("--canvas-grid-major", "rgba(0,0,0,0.28)");
  const primaryColor = readThemeColor("--primary", "#e60076");

  context.clearRect(0, 0, layout.width, layout.height);
  context.fillStyle = surfaceColor;
  context.fillRect(0, 0, layout.width, layout.height);

  for (let row = 0; row < pattern.height; row += 1) {
    for (let column = 0; column < pattern.width; column += 1) {
      const code = pattern.cells[row * pattern.width + column];
      if (code === null) {
        continue;
      }
      const x = layout.headerSize + column * layout.cellSize;
      const y = layout.headerSize + row * layout.cellSize;
      context.fillStyle = paletteByCode.get(code)?.hex ?? surfaceColor;
      context.fillRect(x, y, layout.cellSize, layout.cellSize);
    }
  }

  for (let column = 0; column <= pattern.width; column += 1) {
    const x = layout.headerSize + column * layout.cellSize + 0.5;
    const isTen = column % 10 === 0;
    const isFive = column % 5 === 0;
    context.strokeStyle = isTen ? majorGridColor : isFive ? midGridColor : minorGridColor;
    context.lineWidth = isTen ? 1.25 : isFive ? 1 : 0.5;
    context.beginPath();
    context.moveTo(x, layout.headerSize);
    context.lineTo(x, layout.height);
    context.stroke();
  }

  for (let row = 0; row <= pattern.height; row += 1) {
    const y = layout.headerSize + row * layout.cellSize + 0.5;
    const isTen = row % 10 === 0;
    const isFive = row % 5 === 0;
    context.strokeStyle = isTen ? majorGridColor : isFive ? midGridColor : minorGridColor;
    context.lineWidth = isTen ? 1.25 : isFive ? 1 : 0.5;
    context.beginPath();
    context.moveTo(layout.headerSize, y);
    context.lineTo(layout.width, y);
    context.stroke();
  }

  if (shouldShowBeadCodes(layout.cellSize, beadCodeMode)) {
    const codeFontPx = Math.max(8, Math.round(layout.cellSize * 0.36));
    context.font = `600 ${codeFontPx}px ${CANVAS_MONO_FONT}`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    for (let row = 0; row < pattern.height; row += 1) {
      for (let column = 0; column < pattern.width; column += 1) {
        const code = pattern.cells[row * pattern.width + column];
        if (code === null) {
          continue;
        }
        const backgroundHex = paletteByCode.get(code)?.hex ?? surfaceColor;
        context.fillStyle = readableTextHexOnBackgroundHex(backgroundHex);
        context.fillText(
          code,
          layout.headerSize + column * layout.cellSize + layout.cellSize / 2,
          layout.headerSize + row * layout.cellSize + layout.cellSize / 2 + 0.5
        );
      }
    }
  }

  context.fillStyle = surfaceColor;
  context.fillRect(0, 0, layout.width, layout.headerSize);
  context.fillRect(0, 0, layout.headerSize, layout.height);
  context.fillStyle = mutedTextColor;
  context.textAlign = "center";
  context.textBaseline = "middle";
  const axisFontPx = Math.min(10, Math.max(8, Math.round(layout.cellSize * 0.35)));
  context.font = `500 ${axisFontPx}px ${CANVAS_MONO_FONT}`;
  const showEveryTick = layout.cellSize >= 20;

  for (let column = 0; column < pattern.width; column += 1) {
    const label = column + 1;
    if (!showEveryTick && label !== 1 && label % 5 !== 0) {
      continue;
    }
    const x = layout.headerSize + column * layout.cellSize + layout.cellSize / 2;
    context.fillText(String(label), x, layout.headerSize / 2);
  }

  for (let row = 0; row < pattern.height; row += 1) {
    const label = row + 1;
    if (!showEveryTick && label !== 1 && label % 5 !== 0) {
      continue;
    }
    const y = layout.headerSize + row * layout.cellSize + layout.cellSize / 2;
    context.fillText(String(label), layout.headerSize / 2, y);
  }

  if (lineStartPoint !== null && linePreviewPoint !== null) {
    context.strokeStyle = primaryColor;
    context.lineWidth = 2.5;
    context.beginPath();
    context.moveTo(pointCenter(lineStartPoint, layout).x, pointCenter(lineStartPoint, layout).y);
    context.lineTo(pointCenter(linePreviewPoint, layout).x, pointCenter(linePreviewPoint, layout).y);
    context.stroke();
  }
}
