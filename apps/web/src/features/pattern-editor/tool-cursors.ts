import type { EditorTool } from "./pattern-editor-utils";

const cursorCache = new Map<string, string>();
const DEFAULT_ACCENT_HEX = "#e60076";

function encodeCursorSvg(
  body: string,
  hotspotX: number,
  hotspotY: number,
  fallback: string
): string {
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28">` +
    `<defs><filter id="s" x="-20%" y="-20%" width="140%" height="140%">` +
    `<feDropShadow dx="0" dy="1" stdDeviation="0.9" flood-color="#000" flood-opacity="0.28"/>` +
    `</filter></defs>` +
    `<g filter="url(#s)">${body}</g>` +
    `</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${hotspotX} ${hotspotY}, ${fallback}`;
}

function haloPath(
  d: string,
  fill: string,
  strokeWidth = 1.5,
  haloWidth = 3,
  lineCap: "round" | "butt" = "butt"
): string {
  const capAttr = lineCap === "round" ? ` stroke-linecap="round"` : "";
  const haloFill = fill === "none" ? "none" : "#fff";
  return (
    `<path d="${d}" fill="${haloFill}" stroke="#fff" stroke-width="${haloWidth}" stroke-linejoin="round"${capAttr}/>` +
    `<path d="${d}" fill="${fill}" stroke="#171717" stroke-width="${strokeWidth}" stroke-linejoin="round"${capAttr}/>`
  );
}

function beadDotMarkup(cx: number, cy: number, color: string): string {
  return (
    `<circle cx="${cx}" cy="${cy}" r="4.2" fill="#fff"/>` +
    `<circle cx="${cx}" cy="${cy}" r="3.2" fill="${color}" stroke="#171717" stroke-width="0.9"/>` +
    `<circle cx="${cx}" cy="${cy}" r="1.05" fill="#fff"/>`
  );
}

function buildCursor(tool: EditorTool, color: string, panning: boolean): string {
  if (tool === "hand") {
    const path = panning
      ? "M9.5 14.5V10.8a1.4 1.4 0 0 1 2.8 0V12h.2v-1.7a1.4 1.4 0 0 1 2.8 0V12h.2v-1.2a1.4 1.4 0 0 1 2.8 0v1.6h.2v-.6a1.3 1.3 0 0 1 2.6 0v5.1c0 3.2-2.2 5.6-5.7 5.6h-1.8c-2.6 0-4.3-1.4-5.4-3.4l-1.9-3.3a1.45 1.45 0 0 1 2.4-1.6l.8 1.1z"
      : "M10.2 14.2V7.8a1.3 1.3 0 0 1 2.6 0v4.4h.3V6.3a1.3 1.3 0 0 1 2.6 0v5.9h.3V7.3a1.3 1.3 0 0 1 2.6 0v5.4h.3V9.6a1.25 1.25 0 0 1 2.5 0v6.8c0 3.6-2.3 6.1-5.9 6.1h-1.7c-2.6 0-4.4-1.4-5.5-3.5l-2.1-3.9a1.4 1.4 0 0 1 2.35-1.5l1.65 2z";
    return encodeCursorSvg(
      `<path d="${path}" fill="#fff" stroke="#171717" stroke-width="1.5" stroke-linejoin="round"/>`,
      14,
      14,
      panning ? "grabbing" : "grab"
    );
  }

  if (tool === "pencil") {
    const body =
      haloPath(
        "M4.2 23.8L6.2 17.4L17.9 5.7a2.1 2.1 0 0 1 3 0l1.4 1.4a2.1 2.1 0 0 1 0 3L10.6 21.8L4.2 23.8Z",
        "#171717",
        1.2
      ) +
      `<path d="M6.8 17.8L10.2 21.2L5.1 22.9Z" fill="#fff"/>` +
      `<path d="M15.4 8.2L19.8 12.6" stroke="#fff" stroke-width="1.4"/>` +
      beadDotMarkup(21.5, 21.5, color);
    return encodeCursorSvg(body, 4, 24, "crosshair");
  }

  if (tool === "eraser") {
    const body =
      haloPath(
        "M5.2 17.2L14.8 7.6a2.1 2.1 0 0 1 3 0l4.6 4.6a2.1 2.1 0 0 1 0 3L15.1 22.5H9.5L5.2 18.2a.7.7 0 0 1 0-1Z",
        "#fff"
      ) +
      `<path d="M11 11.4L14.8 7.6a2.1 2.1 0 0 1 3 0l4.6 4.6a2.1 2.1 0 0 1 0 3L18.6 19Z" fill="#171717"/>` +
      haloPath("M6 22.5H21", "none", 1.5, 3, "round");
    return encodeCursorSvg(body, 6, 22, "cell");
  }

  if (tool === "eyedropper") {
    const body =
      haloPath("M4.2 23.8L7.6 22.6L16.8 13.4L14.6 11.2L5.4 20.4L4.2 23.8Z", "#fff", 1.4) +
      haloPath(
        "M13.6 10.2L17.8 14.4L19.4 12.8L18.2 11.6L21.7 8.1a2.1 2.1 0 0 0-3-3L15.2 8.6L14 7.4Z",
        "#171717",
        1.2
      );
    return encodeCursorSvg(body, 4, 24, "crosshair");
  }

  if (tool === "paintBucket") {
    const body =
      haloPath(
        "M7.5 14.2L15.2 6.5a1.5 1.5 0 0 1 2.1 0l5.2 5.2a1.5 1.5 0 0 1 0 2.1l-6.4 6.4a2.2 2.2 0 0 1-3.1 0l-5.5-5.5a.4.4 0 0 1 0-.5Z",
        "#fff"
      ) +
      `<path d="M8.8 14.2H21.2L16.1 19.3a1.6 1.6 0 0 1-2.3 0Z" fill="#171717"/>` +
      haloPath("M5.4 17.4C3.6 19.8 3.2 21.1 3.2 22.1a2.2 2.2 0 0 0 4.4 0c0-1-.4-2.3-2.2-4.7Z", color, 1.1, 2.4);
    return encodeCursorSvg(body, 5, 22, "crosshair");
  }

  const lineCrosshair =
    haloPath("M14 4.5V10.5M14 17.5V23.5M4.5 14H10.5M17.5 14H23.5", "none", 1.5, 3.4, "round") +
    `<circle cx="14" cy="14" r="1.2" fill="#171717" stroke="#fff" stroke-width="0.9"/>` +
    beadDotMarkup(22, 22, color);
  return encodeCursorSvg(lineCrosshair, 14, 14, "crosshair");
}

export function getCanvasCursorValue(
  tool: EditorTool,
  options?: { colorHex?: string; panning?: boolean }
): string {
  const panning = options?.panning === true;
  const usesColor = tool === "pencil" || tool === "paintBucket" || tool === "line";
  const color = usesColor ? (options?.colorHex ?? DEFAULT_ACCENT_HEX) : "";
  const key = `${tool}:${color}:${panning ? "1" : "0"}`;
  const cached = cursorCache.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const value = buildCursor(tool, color, panning);
  if (cursorCache.size > 128) {
    cursorCache.clear();
  }
  cursorCache.set(key, value);
  return value;
}
