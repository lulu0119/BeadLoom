"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactElement
} from "react";
import {
  BotIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  DownloadIcon,
  EllipsisIcon,
  FileDownIcon,
  HashIcon,
  ImageDownIcon,
  ImagePlusIcon,
  LayoutGridIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  PanelRightCloseIcon,
  PanelRightOpenIcon,
  PlusIcon,
  Redo2Icon,
  SettingsIcon,
  Undo2Icon,
  UploadIcon
} from "lucide-react";
import Image from "next/image";
import { useTranslation } from "react-i18next";
import {
  applyLineToCells,
  buildLegend,
  bucketFillPattern,
  commitPatternEdit,
  deletePatternColor,
  drawPatternLine,
  redoPatternHistory,
  replacePatternColor,
  undoPatternHistory,
  type PatternDocument,
  type PatternPoint
} from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import {
  BeadSwatch,
  Button,
  cn,
  DockDivider,
  DockToolButton,
  FloatingDock,
  FloatingPanel,
  FloatingPill,
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
  PanelHeader,
  Popover,
  PopoverPopup,
  PopoverTrigger,
  Separator,
  Sheet,
  SheetDescription,
  SheetHeader,
  SheetPanel,
  SheetPopup,
  SheetTitle
} from "@beadloom/ui";
import { publicPath } from "../../../base-path";
import type { PatternRecord } from "@/lib/pattern-storage";
import type { AppStatusMessage } from "./app-status-message";
import { useAppStore } from "./app-store";
import { ChartChatPanel } from "./chart-chat-panel";
import { PalettePanelContent, QuickPaletteContent } from "./palette-panel";
import {
  CHART_ZOOM_STEPS,
  canvasPointToPatternPoint,
  clampZoom,
  clonePattern,
  computeFitZoom,
  createCanvasLayout,
  drawPatternCanvas,
  getToolIcon,
  stepChartZoom,
  type BeadCodeMode,
  type EditorTool
} from "./pattern-editor-utils";
import { getCanvasCursorValue } from "./tool-cursors";

const EDITOR_TOOLS: readonly { id: EditorTool; shortcut: string }[] = [
  { id: "hand", shortcut: "H" },
  { id: "pencil", shortcut: "B" },
  { id: "eraser", shortcut: "E" },
  { id: "eyedropper", shortcut: "I" },
  { id: "paintBucket", shortcut: "G" },
  { id: "line", shortcut: "L" }
];

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function subscribeDesktopMedia(callback: () => void): () => void {
  if (typeof window.matchMedia !== "function") {
    return () => undefined;
  }
  const media = window.matchMedia(DESKTOP_MEDIA_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getDesktopMediaMatches(): boolean {
  if (typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribeDesktopMedia, getDesktopMediaMatches, () => true);
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export type EditorWorkspaceProps = {
  record: PatternRecord;
  onAppStatus: (message: AppStatusMessage) => void;
  onExportPng: (record: PatternRecord) => void;
  onExportJson: (record: PatternRecord) => void;
  onImportJsonFile: (file: File) => void;
};

export function EditorWorkspace({
  record,
  onAppStatus,
  onExportPng,
  onExportJson,
  onImportJsonFile
}: EditorWorkspaceProps): ReactElement {
  const { t } = useTranslation();
  const isDesktop = useIsDesktop();
  const pattern = record.pattern;

  const zoom = useAppStore((state) => state.zoom);
  const zoomMode = useAppStore((state) => state.zoomMode);
  const beadCodeMode = useAppStore((state) => state.beadCodeMode);
  const activeTool = useAppStore((state) => state.activeTool);
  const activeColor = useAppStore((state) => state.activeColor);
  const recentColors = useAppStore((state) => state.recentColors);
  const lineStartPoint = useAppStore((state) => state.lineStartPoint);
  const linePreviewPoint = useAppStore((state) => state.linePreviewPoint);
  const leftPanelOpen = useAppStore((state) => state.leftPanelOpen);
  const rightPanelOpen = useAppStore((state) => state.rightPanelOpen);
  const mobileSheet = useAppStore((state) => state.mobileSheet);
  const lastAgentEdit = useAppStore((state) => state.lastAgentEdit);

  const setZoom = useAppStore((state) => state.setZoom);
  const setZoomMode = useAppStore((state) => state.setZoomMode);
  const setBeadCodeMode = useAppStore((state) => state.setBeadCodeMode);
  const setActiveTool = useAppStore((state) => state.setActiveTool);
  const setActiveColor = useAppStore((state) => state.setActiveColor);
  const setLineStartPoint = useAppStore((state) => state.setLineStartPoint);
  const setLinePreviewPoint = useAppStore((state) => state.setLinePreviewPoint);
  const toggleLeftPanel = useAppStore((state) => state.toggleLeftPanel);
  const toggleRightPanel = useAppStore((state) => state.toggleRightPanel);
  const setMobileSheet = useAppStore((state) => state.setMobileSheet);
  const setActiveView = useAppStore((state) => state.setActiveView);
  const openPhotoImport = useAppStore((state) => state.openPhotoImport);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);
  const setResizeOpen = useAppStore((state) => state.setResizeOpen);
  const renamePattern = useAppStore((state) => state.renamePattern);
  const updateActivePattern = useAppStore((state) => state.updateActivePattern);
  const clearLastAgentEdit = useAppStore((state) => state.clearLastAgentEdit);

  const [hoveredCell, setHoveredCell] = useState<PatternPoint | null>(null);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [quickPaletteOpen, setQuickPaletteOpen] = useState(false);
  const [titleEdit, setTitleEdit] = useState<{ recordId: string; draft: string } | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 900,
    height: 700
  });
  const [panState, setPanState] = useState<{ recordId: string; x: number; y: number }>({
    recordId: record.id,
    x: 0,
    y: 0
  });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const importInputRef = useRef<HTMLInputElement>(null);
  const strokeOriginRef = useRef<PatternDocument | null>(null);
  const dragStrokeActiveRef = useRef(false);
  const dragStrokeToolRef = useRef<"pencil" | "eraser" | null>(null);
  const dragStrokeLastCellRef = useRef<PatternPoint | null>(null);
  const dragStrokeLatestRef = useRef<PatternDocument | null>(null);
  const panDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const paletteByCode = useMemo(
    () => new Map(defaultPalette.map((color) => [color.code, color])),
    []
  );
  const legend = useMemo(() => pattern.legend ?? buildLegend(pattern.cells), [pattern.cells, pattern.legend]);

  const editingTitle = titleEdit !== null && titleEdit.recordId === record.id;
  const titleDraft = editingTitle ? titleEdit.draft : record.title;
  const panOffset =
    zoomMode === "fit" || panState.recordId !== record.id
      ? { x: 0, y: 0 }
      : { x: panState.x, y: panState.y };

  useEffect(() => {
    const node = stageRef.current;
    if (node === null) {
      return;
    }
    function measure(): void {
      if (node === null) {
        return;
      }
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    }
    measure();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [leftPanelOpen, rightPanelOpen, isDesktop]);

  const effectiveZoom = useMemo(() => {
    if (zoomMode === "fit") {
      return computeFitZoom(
        pattern,
        stageSize.width,
        stageSize.height,
        isDesktop ? 72 : 28,
        isDesktop ? 132 : 48
      );
    }
    return zoom;
  }, [isDesktop, pattern, stageSize.height, stageSize.width, zoom, zoomMode]);

  const canvasLayout = useMemo(
    () => createCanvasLayout(pattern, effectiveZoom),
    [effectiveZoom, pattern]
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    drawPatternCanvas(
      canvas,
      pattern,
      paletteByCode,
      canvasLayout,
      lineStartPoint,
      linePreviewPoint,
      beadCodeMode
    );
  }, [beadCodeMode, canvasLayout, linePreviewPoint, lineStartPoint, paletteByCode, pattern]);

  const handleUndo = useCallback((): void => {
    const history = pattern.history;
    if (history === undefined || history.past.length === 0) {
      onAppStatus({ tone: "muted", key: "status.noUndo" });
      return;
    }
    const undone = undoPatternHistory(history);
    updateActivePattern(undone.pattern);
  }, [onAppStatus, pattern.history, updateActivePattern]);

  const handleRedo = useCallback((): void => {
    const history = pattern.history;
    if (history === undefined || history.future.length === 0) {
      onAppStatus({ tone: "muted", key: "status.noRedo" });
      return;
    }
    const redone = redoPatternHistory(history);
    updateActivePattern(redone.pattern);
  }, [onAppStatus, pattern.history, updateActivePattern]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent): void {
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.code === "Space" && !event.repeat) {
        event.preventDefault();
        setSpacePressed(true);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        if (event.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "y") {
        event.preventDefault();
        handleRedo();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const key = event.key.toLowerCase();
      if (key === "b") setActiveTool("pencil");
      else if (key === "e") setActiveTool("eraser");
      else if (key === "i") setActiveTool("eyedropper");
      else if (key === "g") setActiveTool("paintBucket");
      else if (key === "l") setActiveTool("line");
      else if (key === "h") setActiveTool("hand");
      else if (key === "[") toggleLeftPanel();
      else if (key === "]") toggleRightPanel();
      else if (key === "0") setZoomMode("fit");
      else if (key === "=" || key === "+") setZoom(stepChartZoom(effectiveZoom, 1), "manual");
      else if (key === "-") setZoom(stepChartZoom(effectiveZoom, -1), "manual");
    }

    function handleKeyUp(event: KeyboardEvent): void {
      if (event.code === "Space") {
        setSpacePressed(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [effectiveZoom, handleRedo, handleUndo, setActiveTool, setZoom, setZoomMode, toggleLeftPanel, toggleRightPanel]);

  function handleStageWheel(event: React.WheelEvent<HTMLDivElement>): void {
    if (event.ctrlKey || event.metaKey || Math.abs(event.deltaY) > 0) {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
      const nextZoom = clampZoom(effectiveZoom * factor);
      setZoom(nextZoom, "manual");
    }
  }

  function handleCanvasClick(event: React.MouseEvent<HTMLCanvasElement>): void {
    const point = canvasPointToPatternPoint(
      event.currentTarget,
      event.clientX,
      event.clientY,
      pattern,
      canvasLayout
    );
    if (point === null) {
      return;
    }

    if (event.altKey || activeTool === "eyedropper") {
      const code = pattern.cells[point.row * pattern.width + point.column];
      if (code === null) {
        onAppStatus({ tone: "accent", key: "status.emptyCellEyedropper" });
        return;
      }
      setActiveColor(code);
      return;
    }

    if (activeTool === "paintBucket") {
      clearLastAgentEdit();
      updateActivePattern(bucketFillPattern(pattern, point, activeColor));
    }
  }

  function handleCanvasPointerDown(event: React.PointerEvent<HTMLCanvasElement>): void {
    if (activeTool === "hand" || spacePressed || event.button === 1) {
      panDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: panOffset.x,
        originY: panOffset.y
      };
      setIsPanning(true);
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        return;
      }
      return;
    }

    if (event.altKey) {
      return;
    }

    if (activeTool === "pencil" || activeTool === "eraser") {
      if (event.button !== 0) {
        return;
      }
      const point = canvasPointToPatternPoint(
        event.currentTarget,
        event.clientX,
        event.clientY,
        pattern,
        canvasLayout
      );
      if (point === null) {
        return;
      }
      clearLastAgentEdit();
      dragStrokeActiveRef.current = true;
      dragStrokeToolRef.current = activeTool;
      dragStrokeLastCellRef.current = point;
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        void 0;
      }
      const targetCode = activeTool === "eraser" ? null : activeColor;
      strokeOriginRef.current = clonePattern(pattern);
      updateActivePattern((currentPattern) => {
        const cells = applyLineToCells(currentPattern, point, point, targetCode);
        const next = { ...currentPattern, cells, legend: buildLegend(cells) };
        dragStrokeLatestRef.current = next;
        return next;
      });
      return;
    }

    if (activeTool === "line") {
      const point = canvasPointToPatternPoint(
        event.currentTarget,
        event.clientX,
        event.clientY,
        pattern,
        canvasLayout
      );
      setLineStartPoint(point);
      setLinePreviewPoint(point);
    }
  }

  function handleCanvasPointerMove(event: React.PointerEvent<HTMLCanvasElement>): void {
    const pan = panDragRef.current;
    if (pan !== null && pan.pointerId === event.pointerId) {
      setPanState({
        recordId: record.id,
        x: pan.originX + (event.clientX - pan.startX),
        y: pan.originY + (event.clientY - pan.startY)
      });
      return;
    }

    const hovered = canvasPointToPatternPoint(
      event.currentTarget,
      event.clientX,
      event.clientY,
      pattern,
      canvasLayout
    );
    setHoveredCell(hovered);

    if (activeTool === "line" && lineStartPoint !== null) {
      setLinePreviewPoint(hovered);
    }

    const strokeTool = dragStrokeToolRef.current;
    if (dragStrokeActiveRef.current && (strokeTool === "pencil" || strokeTool === "eraser")) {
      const canvas = event.currentTarget;
      const clientX = event.clientX;
      const clientY = event.clientY;
      const targetCode = strokeTool === "eraser" ? null : activeColor;
      updateActivePattern((currentPattern) => {
        const current = canvasPointToPatternPoint(canvas, clientX, clientY, currentPattern, canvasLayout);
        const last = dragStrokeLastCellRef.current;
        if (current === null || last === null) {
          return currentPattern;
        }
        if (current.column === last.column && current.row === last.row) {
          return currentPattern;
        }
        const nextCells = applyLineToCells(currentPattern, last, current, targetCode);
        const next = { ...currentPattern, cells: nextCells, legend: buildLegend(nextCells) };
        dragStrokeLastCellRef.current = current;
        dragStrokeLatestRef.current = next;
        return next;
      });
    }
  }

  function finishPanDrag(event: React.PointerEvent<HTMLCanvasElement>): boolean {
    if (panDragRef.current === null || panDragRef.current.pointerId !== event.pointerId) {
      return false;
    }
    panDragRef.current = null;
    setIsPanning(false);
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      void 0;
    }
    return true;
  }

  function finishDragStroke(event: React.PointerEvent<HTMLCanvasElement>): void {
    if (!dragStrokeActiveRef.current) {
      return;
    }
    dragStrokeActiveRef.current = false;
    dragStrokeLastCellRef.current = null;
    dragStrokeToolRef.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      void 0;
    }
    const snapshot = dragStrokeLatestRef.current;
    const origin = strokeOriginRef.current;
    dragStrokeLatestRef.current = null;
    strokeOriginRef.current = null;
    if (snapshot !== null && origin !== null) {
      updateActivePattern(commitPatternEdit(origin, snapshot));
    }
  }

  function handleCanvasPointerCancel(event: React.PointerEvent<HTMLCanvasElement>): void {
    finishPanDrag(event);
    finishDragStroke(event);
  }

  function handleCanvasPointerUp(event: React.PointerEvent<HTMLCanvasElement>): void {
    finishDragStroke(event);

    if (finishPanDrag(event)) {
      return;
    }

    if (activeTool === "line" && lineStartPoint !== null && linePreviewPoint !== null) {
      clearLastAgentEdit();
      updateActivePattern(drawPatternLine(pattern, lineStartPoint, linePreviewPoint, activeColor));
    }
    setLineStartPoint(null);
    setLinePreviewPoint(null);
  }

  function commitTitle(): void {
    const trimmed = titleDraft.trim();
    if (trimmed.length > 0 && trimmed !== record.title) {
      renamePattern(record.id, trimmed);
    }
    setTitleEdit(null);
  }

  function handleReplaceColor(fromCode: string, count: number): void {
    clearLastAgentEdit();
    updateActivePattern(replacePatternColor(pattern, fromCode, activeColor));
    onAppStatus({
      tone: "muted",
      key: "status.colorReplaced",
      params: { from: fromCode, count, to: activeColor },
      action: { labelKey: "status.undoAction", onClick: handleUndo }
    });
  }

  function handleDeleteColor(fromCode: string, count: number): void {
    clearLastAgentEdit();
    updateActivePattern(deletePatternColor(pattern, fromCode));
    onAppStatus({
      tone: "muted",
      key: "status.colorDeleted",
      params: { from: fromCode, count },
      action: { labelKey: "status.undoAction", onClick: handleUndo }
    });
  }

  function cycleBeadCodeMode(): void {
    const order: readonly BeadCodeMode[] = ["auto", "always", "never"];
    const next = order[(order.indexOf(beadCodeMode) + 1) % order.length]!;
    setBeadCodeMode(next);
  }

  const activeColorHex = paletteByCode.get(activeColor)?.hex ?? "#ffffff";
  const hoveredCode =
    hoveredCell !== null ? pattern.cells[hoveredCell.row * pattern.width + hoveredCell.column] : null;
  const hoveredHex = hoveredCode !== null ? paletteByCode.get(hoveredCode)?.hex ?? null : null;
  const canUndo = (pattern.history?.past.length ?? 0) > 0;
  const canRedo = (pattern.history?.future.length ?? 0) > 0;
  const zoomLabel = zoomMode === "fit" ? t("workspace.zoomFit") : `${Math.round(effectiveZoom * 100)}%`;
  const effectiveCursorTool: EditorTool = spacePressed ? "hand" : activeTool;
  const canvasCursor = getCanvasCursorValue(effectiveCursorTool, {
    colorHex: activeColorHex,
    panning: isPanning
  });

  const beadCodeLabel =
    beadCodeMode === "always"
      ? t("workspace.beadCodesAlways")
      : beadCodeMode === "never"
        ? t("workspace.beadCodesNever")
        : t("workspace.beadCodesAuto");

  const logoMenu = (
    <Menu>
      <MenuTrigger
        aria-label={t("header.mainMenu")}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-md px-1.5 transition-colors hover:bg-muted"
      >
        <Image
          alt={t("header.logoAlt")}
          className="rounded"
          height={20}
          src={publicPath("/android-chrome-192x192.png")}
          width={20}
        />
        <ChevronDownIcon className="size-3 text-muted-foreground" />
      </MenuTrigger>
      <MenuPopup align="start" side="bottom">
        <MenuItem onClick={() => setActiveView("library")}>
          <LayoutGridIcon />
          <span>{t("header.openLibrary")}</span>
        </MenuItem>
        <MenuItem onClick={() => setActiveView("start")}>
          <PlusIcon />
          <span>{t("library.newChart")}</span>
        </MenuItem>
        <MenuItem onClick={() => openPhotoImport(null)}>
          <ImagePlusIcon />
          <span>{t("library.importImage")}</span>
        </MenuItem>
        <MenuItem onClick={() => importInputRef.current?.click()}>
          <UploadIcon />
          <span>{t("library.importJson")}</span>
        </MenuItem>
        <MenuSeparator />
        <MenuItem onClick={() => setSettingsOpen(true)}>
          <SettingsIcon />
          <span>{t("settings.open")}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );

  const zoomMenu = (
    <Menu>
      <MenuTrigger
        aria-label={t("workspace.chartZoom")}
        className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md px-2 text-xs font-medium text-muted-foreground tabular-nums transition-colors hover:bg-muted hover:text-foreground"
      >
        <span>{zoomLabel}</span>
        <ChevronDownIcon className="size-3" />
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        <MenuItem onClick={() => setZoomMode("fit")}>
          <span>{t("workspace.zoomFit")}</span>
        </MenuItem>
        <MenuSeparator />
        {CHART_ZOOM_STEPS.map((step) => (
          <MenuItem key={step} onClick={() => setZoom(step, "manual")}>
            <span className="font-mono tabular-nums">{Math.round(step * 100)}%</span>
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem onClick={cycleBeadCodeMode}>
          <HashIcon />
          <span>{beadCodeLabel}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );

  const exportMenu = (
    <Menu>
      <MenuTrigger
        render={<Button size="sm" variant="secondary" />}
      >
        <DownloadIcon />
        <span>{t("header.export")}</span>
      </MenuTrigger>
      <MenuPopup align="end" side="bottom">
        <MenuItem onClick={() => onExportPng(record)}>
          <ImageDownIcon />
          <span>{t("header.exportPng")}</span>
        </MenuItem>
        <MenuItem onClick={() => onExportJson(record)}>
          <FileDownIcon />
          <span>{t("header.exportJson")}</span>
        </MenuItem>
      </MenuPopup>
    </Menu>
  );

  const paletteContent = (
    <PalettePanelContent
      activeColor={activeColor}
      legend={legend}
      paletteByCode={paletteByCode}
      onDeleteColor={handleDeleteColor}
      onReplaceColor={handleReplaceColor}
      onSelectColor={(code) => {
        setActiveColor(code);
        if (!isDesktop) {
          setMobileSheet("none");
        }
      }}
    />
  );

  return (
    <div className="relative h-full min-h-0 flex-1 overflow-hidden bg-background">
      <input
        accept="application/json,.json"
        className="hidden"
        ref={importInputRef}
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) {
            onImportJsonFile(file);
          }
          event.currentTarget.value = "";
        }}
      />

      {!isDesktop ? (
        <header className="flex h-12 items-center gap-1 border-b border-border bg-surface px-2">
          <Button
            aria-label={t("header.openLibrary")}
            size="icon"
            variant="ghost"
            onClick={() => setActiveView("library")}
          >
            <LayoutGridIcon />
          </Button>
          <div className="flex min-w-0 flex-1 flex-col items-center">
            <span className="max-w-full truncate text-[13px] font-semibold text-foreground">
              {record.title}
            </span>
            <span className="font-mono text-[10px] text-muted-foreground">
              {pattern.width} × {pattern.height}
            </span>
          </div>
          <Button
            aria-label={t("sidePanels.undo")}
            disabled={!canUndo}
            size="icon"
            variant="ghost"
            onClick={handleUndo}
          >
            <Undo2Icon />
          </Button>
          <Menu>
            <MenuTrigger
              aria-label={t("workspace.moreActions")}
              render={<Button size="icon" variant="ghost" />}
            >
              <EllipsisIcon />
            </MenuTrigger>
            <MenuPopup align="end" side="bottom">
              <MenuItem onClick={() => setResizeOpen(true)}>
                <span>{t("sizeChip.resizeTitle")}</span>
              </MenuItem>
              <MenuItem onClick={() => onExportPng(record)}>
                <ImageDownIcon />
                <span>{t("header.exportPng")}</span>
              </MenuItem>
              <MenuItem onClick={() => onExportJson(record)}>
                <FileDownIcon />
                <span>{t("header.exportJson")}</span>
              </MenuItem>
              <MenuSeparator />
              <MenuItem onClick={() => setSettingsOpen(true)}>
                <SettingsIcon />
                <span>{t("settings.open")}</span>
              </MenuItem>
            </MenuPopup>
          </Menu>
        </header>
      ) : null}

      {isDesktop && leftPanelOpen ? (
        <FloatingPanel aria-label={t("workspace.paletteAside")} side="left">
          <PanelHeader>
            {logoMenu}
            <span className="flex-1" />
            <Button
              aria-label={t("header.openLibrary")}
              size="icon"
              variant="ghost"
              onClick={() => setActiveView("library")}
            >
              <LayoutGridIcon />
            </Button>
            <Button
              aria-label={t("workspace.dismissPalette")}
              size="icon"
              variant="ghost"
              onClick={toggleLeftPanel}
            >
              <PanelLeftCloseIcon />
            </Button>
          </PanelHeader>

          <div className="flex h-10 shrink-0 items-center gap-1.5 border-b border-border px-2.5">
            {editingTitle ? (
              <input
                aria-label={t("workspace.renameChart")}
                autoFocus
                className="h-6 min-w-0 flex-1 rounded-md border border-ring bg-surface px-1.5 text-[13px] font-semibold text-foreground outline-none ring-[3px] ring-ring/24"
                value={titleDraft}
                onBlur={commitTitle}
                onChange={(event) =>
                  setTitleEdit({ recordId: record.id, draft: event.currentTarget.value })
                }
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    commitTitle();
                  } else if (event.key === "Escape") {
                    setTitleEdit(null);
                  }
                }}
              />
            ) : (
              <button
                aria-label={t("workspace.renameChart")}
                className="min-w-0 flex-1 cursor-pointer truncate rounded px-1 py-0.5 text-left text-[13px] font-semibold text-foreground transition-colors hover:bg-muted"
                type="button"
                onClick={() => setTitleEdit({ recordId: record.id, draft: record.title })}
              >
                {record.title}
              </button>
            )}
            <button
              aria-label={t("sizeChip.aria")}
              className="inline-flex h-5.5 shrink-0 cursor-pointer items-center rounded bg-muted px-1.5 font-mono text-[11px] text-muted-foreground transition-colors hover:bg-fill hover:text-foreground"
              type="button"
              onClick={() => setResizeOpen(true)}
            >
              {pattern.width} × {pattern.height}
            </button>
          </div>

          {paletteContent}
        </FloatingPanel>
      ) : null}

      {isDesktop && !leftPanelOpen ? (
        <FloatingPill side="left">
          {logoMenu}
          <Separator orientation="vertical" />
          <button
            aria-label={t("workspace.renameChart")}
            className="max-w-36 cursor-pointer truncate rounded px-1.5 py-0.5 text-[13px] font-semibold text-foreground hover:bg-muted"
            type="button"
            onClick={() => {
              toggleLeftPanel();
              setTitleEdit({ recordId: record.id, draft: record.title });
            }}
          >
            {record.title}
          </button>
          <button
            aria-label={t("sizeChip.aria")}
            className="inline-flex h-5.5 cursor-pointer items-center rounded bg-muted px-1.5 font-mono text-[11px] text-muted-foreground hover:bg-fill hover:text-foreground"
            type="button"
            onClick={() => setResizeOpen(true)}
          >
            {pattern.width} × {pattern.height}
          </button>
          <Separator orientation="vertical" />
          <Button
            aria-label={t("workspace.openPalette")}
            size="icon"
            variant="ghost"
            onClick={toggleLeftPanel}
          >
            <PanelLeftOpenIcon />
          </Button>
        </FloatingPill>
      ) : null}

      {isDesktop && rightPanelOpen ? (
        <FloatingPanel aria-label={t("chat.messages")} side="right">
          <PanelHeader>
            <Button
              aria-label={t("chat.hidePanel")}
              size="icon"
              variant="ghost"
              onClick={toggleRightPanel}
            >
              <PanelRightCloseIcon />
            </Button>
            <span className="flex-1" />
            {zoomMenu}
            {exportMenu}
            <Button
              aria-label={t("settings.open")}
              size="icon"
              variant="ghost"
              onClick={() => setSettingsOpen(true)}
            >
              <SettingsIcon />
            </Button>
          </PanelHeader>

          <div className="flex h-10 shrink-0 items-center border-b border-border px-3">
            <h2 className="whitespace-nowrap text-[13px] font-semibold text-foreground">
              {t("chat.title")}
            </h2>
          </div>

          <ChartChatPanel />
        </FloatingPanel>
      ) : null}

      {isDesktop && !rightPanelOpen ? (
        <FloatingPill side="right">
          <Button
            aria-label={t("chat.showPanel")}
            size="icon"
            variant="ghost"
            onClick={toggleRightPanel}
          >
            <PanelRightOpenIcon />
          </Button>
          <Separator orientation="vertical" />
          {zoomMenu}
          {exportMenu}
          <Button
            aria-label={t("settings.open")}
            size="icon"
            variant="ghost"
            onClick={() => setSettingsOpen(true)}
          >
            <SettingsIcon />
          </Button>
        </FloatingPill>
      ) : null}

      <main
        className={cn(
          "absolute flex items-center justify-center overflow-hidden bg-background",
          isDesktop
            ? cn(
                "inset-y-0",
                leftPanelOpen ? "left-[264px]" : "left-0",
                rightPanelOpen ? "right-[324px]" : "right-0"
              )
            : "inset-x-0 top-12 bottom-[calc(4rem+env(safe-area-inset-bottom,0px))]"
        )}
        ref={stageRef}
        style={effectiveCursorTool === "hand" ? { cursor: canvasCursor } : undefined}
        onWheel={handleStageWheel}
      >
        {isDesktop && hoveredCell !== null ? (
          <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex h-6 items-center gap-1.5 rounded-md bg-surface/90 px-2 text-[11px] text-muted-foreground shadow-xs ring-1 ring-black/6 backdrop-blur-xs">
            {hoveredHex !== null ? (
              <span
                className="size-2.5 rounded-full ring-1 ring-inset ring-black/20"
                style={{ backgroundColor: hoveredHex }}
              />
            ) : null}
            <span className="font-mono tabular-nums">
              {t("workspace.hoverReadout", {
                column: hoveredCell.column + 1,
                row: hoveredCell.row + 1
              })}
              {hoveredCode !== null ? ` · ${hoveredCode}` : ""}
            </span>
          </div>
        ) : null}

        <div
          className="relative"
          style={{
            transform: `translate(${panOffset.x}px, ${panOffset.y}px)`
          }}
        >
          <canvas
            aria-label={t("workspace.editableBeadPattern")}
            className="block bg-surface shadow-canvas max-md:touch-none"
            data-cursor-tool={effectiveCursorTool}
            ref={canvasRef}
            style={{
              width: canvasLayout.width,
              height: canvasLayout.height,
              cursor: canvasCursor
            }}
            onClick={handleCanvasClick}
            onLostPointerCapture={handleCanvasPointerCancel}
            onPointerCancel={handleCanvasPointerCancel}
            onPointerDown={handleCanvasPointerDown}
            onPointerLeave={() => setHoveredCell(null)}
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
          />

          {lastAgentEdit !== null ? (
            <div
              className="pointer-events-none absolute border-[1.5px] border-primary"
              style={{
                left: canvasLayout.headerSize + lastAgentEdit.bounds.minColumn * canvasLayout.cellSize - 1,
                top: canvasLayout.headerSize + lastAgentEdit.bounds.minRow * canvasLayout.cellSize - 1,
                width:
                  (lastAgentEdit.bounds.maxColumn - lastAgentEdit.bounds.minColumn + 1) *
                    canvasLayout.cellSize +
                  2,
                height:
                  (lastAgentEdit.bounds.maxRow - lastAgentEdit.bounds.minRow + 1) *
                    canvasLayout.cellSize +
                  2
              }}
            >
              <span className="absolute -top-1 -left-1 size-1.5 border border-primary bg-surface" />
              <span className="absolute -top-1 -right-1 size-1.5 border border-primary bg-surface" />
              <span className="absolute -bottom-1 -left-1 size-1.5 border border-primary bg-surface" />
              <span className="absolute -right-1 -bottom-1 size-1.5 border border-primary bg-surface" />
              <span className="absolute -top-6 left-1/2 -translate-x-1/2 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap text-primary-foreground">
                {t("chat.editedCellsTag", { count: lastAgentEdit.bounds.count })}
              </span>
            </div>
          ) : null}
        </div>

        {isDesktop ? (
          <FloatingDock aria-label={t("workspace.editorToolsAside")}>
            {EDITOR_TOOLS.map((tool) => {
              const Icon = getToolIcon(tool.id);
              return (
                <DockToolButton
                  active={activeTool === tool.id}
                  key={tool.id}
                  label={t(`workspace.tools.${tool.id}`)}
                  shortcut={tool.shortcut}
                  onClick={() => setActiveTool(tool.id)}
                >
                  <Icon />
                </DockToolButton>
              );
            })}

            <DockDivider />

            <Popover open={quickPaletteOpen} onOpenChange={setQuickPaletteOpen}>
              <PopoverTrigger
                aria-label={t("workspace.currentColorAria", { code: activeColor })}
                className={cn(
                  "inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-1.5 transition-colors hover:bg-muted",
                  quickPaletteOpen && "bg-muted ring-1 ring-border-strong"
                )}
              >
                <BeadSwatch hex={activeColorHex} size="md" />
                <span className="font-mono text-[11px] font-medium text-foreground">
                  {activeColor}
                </span>
                <ChevronUpIcon className="size-3 text-muted-foreground" />
              </PopoverTrigger>
              <PopoverPopup align="center" side="top" sideOffset={10}>
                <QuickPaletteContent
                  activeColor={activeColor}
                  legend={legend}
                  paletteByCode={paletteByCode}
                  recentColors={recentColors}
                  onOpenFullPalette={
                    leftPanelOpen
                      ? undefined
                      : () => {
                          setQuickPaletteOpen(false);
                          toggleLeftPanel();
                        }
                  }
                  onSelectColor={(code) => {
                    setActiveColor(code);
                    setQuickPaletteOpen(false);
                  }}
                />
              </PopoverPopup>
            </Popover>

            <DockDivider />

            <DockToolButton
              disabled={!canUndo}
              label={t("sidePanels.undo")}
              shortcut="⌘Z"
              onClick={handleUndo}
            >
              <Undo2Icon />
            </DockToolButton>
            <DockToolButton
              disabled={!canRedo}
              label={t("sidePanels.redo")}
              shortcut="⇧⌘Z"
              onClick={handleRedo}
            >
              <Redo2Icon />
            </DockToolButton>
          </FloatingDock>
        ) : null}
      </main>

      {!isDesktop ? (
        <div
          aria-label={t("workspace.editorToolsAside")}
          className="fixed inset-x-0 bottom-0 z-20 flex h-[calc(4rem+env(safe-area-inset-bottom,0px))] items-center justify-between border-t border-border bg-surface px-3 pb-[env(safe-area-inset-bottom,0px)]"
          role="toolbar"
        >
          <button
            aria-label={t("workspace.openPalette")}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-full"
            type="button"
            onClick={() => setMobileSheet("palette")}
          >
            <BeadSwatch hex={activeColorHex} size="lg" />
          </button>
          {(["pencil", "eraser", "eyedropper", "paintBucket"] as const).map((toolId) => {
            const Icon = getToolIcon(toolId);
            const active = activeTool === toolId;
            return (
              <button
                aria-current={active ? "true" : undefined}
                aria-label={t(`workspace.tools.${toolId}`)}
                className={cn(
                  "inline-flex size-10 cursor-pointer items-center justify-center rounded-lg transition-colors [&_svg]:size-5",
                  active ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-muted"
                )}
                key={toolId}
                type="button"
                onClick={() => setActiveTool(toolId)}
              >
                <Icon />
              </button>
            );
          })}
          <Separator orientation="vertical" />
          <button
            aria-label={t("chat.showPanel")}
            className="inline-flex size-10 cursor-pointer items-center justify-center rounded-lg text-foreground hover:bg-muted"
            type="button"
            onClick={() => setMobileSheet("agent")}
          >
            <BotIcon className="size-5" />
          </button>
        </div>
      ) : null}

      <Sheet open={!isDesktop && mobileSheet === "palette"} onOpenChange={(open) => setMobileSheet(open ? "palette" : "none")}>
        <SheetPopup closeLabel={t("dialog.close")} side="bottom">
          <SheetHeader>
            <SheetTitle>{t("workspace.paletteAside")}</SheetTitle>
            <SheetDescription>{t("workspace.paletteAside")}</SheetDescription>
          </SheetHeader>
          <SheetPanel className="flex max-h-[65dvh] flex-col overflow-hidden">
            {paletteContent}
          </SheetPanel>
        </SheetPopup>
      </Sheet>

      <Sheet open={!isDesktop && mobileSheet === "agent"} onOpenChange={(open) => setMobileSheet(open ? "agent" : "none")}>
        <SheetPopup closeLabel={t("dialog.close")} side="bottom">
          <SheetHeader>
            <SheetTitle>{t("chat.title")}</SheetTitle>
            <SheetDescription>{t("chat.title")}</SheetDescription>
          </SheetHeader>
          <SheetPanel className="flex h-[65dvh] flex-col overflow-hidden">
            <ChartChatPanel />
          </SheetPanel>
        </SheetPopup>
      </Sheet>
    </div>
  );
}
