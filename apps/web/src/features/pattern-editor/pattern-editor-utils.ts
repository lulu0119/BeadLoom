import type { LucideIcon } from "lucide-react";
import { Eraser, Hand, PaintBucket, Pencil, Pipette, Slash } from "lucide-react";
import type { PatternDocument } from "@beadloom/core";

export {
  CHART_ZOOM_STEPS,
  canvasPointToPatternPoint,
  clampZoom,
  computeChangedCellsBounds,
  computeFitZoom,
  createCanvasLayout,
  drawPatternCanvas,
  readThemeColor,
  shouldShowBeadCodes,
  snapZoomToChartStep,
  stepChartZoom,
  type BeadCodeMode,
  type CanvasLayout,
  type CellBounds
} from "./canvas-viewport";

export type EditorTool = "pencil" | "eraser" | "eyedropper" | "paintBucket" | "hand" | "line";

export function clonePattern(pattern: PatternDocument): PatternDocument {
  return {
    version: pattern.version,
    width: pattern.width,
    height: pattern.height,
    cells: [...pattern.cells],
    legend: pattern.legend === undefined ? undefined : pattern.legend.map((item) => ({ ...item })),
    history:
      pattern.history === undefined
        ? undefined
        : {
            past: pattern.history.past.map((snapshot) => ({
              ...snapshot,
              cells: [...snapshot.cells],
              legend:
                snapshot.legend === undefined ? undefined : snapshot.legend.map((item) => ({ ...item }))
            })),
            present: {
              ...pattern.history.present,
              cells: [...pattern.history.present.cells],
              legend:
                pattern.history.present.legend === undefined
                  ? undefined
                  : pattern.history.present.legend.map((item) => ({ ...item }))
            },
            future: pattern.history.future.map((snapshot) => ({
              ...snapshot,
              cells: [...snapshot.cells],
              legend:
                snapshot.legend === undefined ? undefined : snapshot.legend.map((item) => ({ ...item }))
            }))
          }
  };
}

const toolIcons: Record<EditorTool, LucideIcon> = {
  pencil: Pencil,
  eraser: Eraser,
  eyedropper: Pipette,
  paintBucket: PaintBucket,
  hand: Hand,
  line: Slash
};

export function getToolIcon(tool: EditorTool): LucideIcon {
  return toolIcons[tool];
}

export function getCanvasCursorClassName(activeTool: EditorTool): string {
  return activeTool === "hand" ? "cursor-grab" : "cursor-crosshair";
}
