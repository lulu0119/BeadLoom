"use client";

import {
  useEffect,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
  type ReactElement
} from "react";
import {
  ArrowLeftIcon,
  EraserIcon,
  ImagePlusIcon,
  PencilIcon,
  PipetteIcon,
  SettingsIcon,
  Undo2Icon,
  UploadIcon
} from "lucide-react";
import Image from "next/image";
import { useTranslation } from "react-i18next";
import { defaultPalette, type BeadColor } from "@beadloom/palettes";
import {
  BeadSwatch,
  Button,
  cn,
  DockDivider,
  DockToolButton,
  FloatingDock,
  FloatingPill,
  Input,
  SegmentedControl,
  SegmentedControlItem,
  Separator
} from "@beadloom/ui";
import { publicPath } from "../../../base-path";
import { DEFAULT_CHART_SIZE, parseChartDimension } from "./chart-size";
import { getCanvasCursorValue } from "./tool-cursors";

const BLANK_PRESETS: readonly number[] = [32, 48, 64];
const PEGBOARD_STEP = 24;
const SANDBOX_SWATCH_CODES = ["F4", "F22", "B8", "B14", "A6", "A25", "C4", "D6"] as const;

const PALETTE_BY_CODE = new Map<string, BeadColor>(
  defaultPalette.map((color) => [color.code, color])
);

const SANDBOX_SWATCHES: readonly BeadColor[] = SANDBOX_SWATCH_CODES.map(
  (code) => PALETTE_BY_CODE.get(code) ?? defaultPalette[0]
);

type LaunchTab = "photo" | "blank";
type SandboxTool = "pencil" | "eraser" | "eyedropper";
type SandboxState = {
  beads: Map<string, string>;
  history: Map<string, string>[];
};

export type StartViewProps = {
  canReturnToEditor: boolean;
  onReturnToEditor: () => void;
  onStartBlank: (width: number, height: number) => void;
  onStartPhoto: (file?: File | null) => void;
  onImportJsonFile: (file: File) => void;
  onOpenSettings: () => void;
};

function buildSeededBeads(columns: number, rows: number): Map<string, string> {
  const beads = new Map<string, string>();
  const leftCol = Math.max(2, Math.round(columns * 0.1));
  const topRow = Math.max(4, Math.round(rows * 0.2));
  const heartOffsets: ReadonlyArray<readonly [number, number, string]> = [
    [0, 0, "F4"],
    [1, 0, "F4"],
    [2, 0, "F4"],
    [0, 1, "F4"],
    [1, 1, "F22"],
    [2, 1, "F4"],
    [1, 2, "F4"]
  ];
  for (const [dx, dy, code] of heartOffsets) {
    beads.set(`${leftCol + dx},${topRow + dy}`, code);
  }

  if (columns >= 32) {
    const rightCol = Math.min(columns - 5, Math.round(columns * 0.82));
    const midRow = Math.max(5, Math.round(rows * 0.3));
    const leafOffsets: ReadonlyArray<readonly [number, number, string]> = [
      [0, 0, "B8"],
      [1, 0, "B8"],
      [2, 0, "B14"],
      [1, 1, "B8"],
      [2, 1, "B8"]
    ];
    for (const [dx, dy, code] of leafOffsets) {
      beads.set(`${rightCol + dx},${midRow + dy}`, code);
    }

    const bottomCol = Math.min(columns - 4, Math.round(columns * 0.78));
    const bottomRow = Math.min(rows - 5, Math.round(rows * 0.72));
    const warmOffsets: ReadonlyArray<readonly [number, number, string]> = [
      [0, 0, "A6"],
      [1, 0, "A6"],
      [1, 1, "A25"]
    ];
    for (const [dx, dy, code] of warmOffsets) {
      beads.set(`${bottomCol + dx},${bottomRow + dy}`, code);
    }
  }

  return beads;
}

function drawPegboardCanvas(
  canvas: HTMLCanvasElement,
  beads: ReadonlyMap<string, string>,
  width: number,
  height: number
): void {
  const ratio = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.round(width * ratio));
  canvas.height = Math.max(1, Math.round(height * ratio));
  const context = canvas.getContext("2d");
  if (context === null) {
    return;
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);

  const styles = getComputedStyle(canvas);
  const bgColor = styles.backgroundColor;
  const pegColor = styles.color;

  context.fillStyle = bgColor;
  context.fillRect(0, 0, width, height);

  const columns = Math.ceil(width / PEGBOARD_STEP);
  const rows = Math.ceil(height / PEGBOARD_STEP);

  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const centerX = column * PEGBOARD_STEP + PEGBOARD_STEP / 2;
      const centerY = row * PEGBOARD_STEP + PEGBOARD_STEP / 2;
      const code = beads.get(`${column},${row}`);
      const color = code !== undefined ? PALETTE_BY_CODE.get(code) : undefined;
      if (color !== undefined) {
        context.fillStyle = color.hex;
        context.beginPath();
        context.arc(centerX, centerY, 9.5, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = bgColor;
        context.beginPath();
        context.arc(centerX, centerY, 3.2, 0, Math.PI * 2);
        context.fill();
      } else {
        context.fillStyle = pegColor;
        context.beginPath();
        context.arc(centerX, centerY, 1.5, 0, Math.PI * 2);
        context.fill();
      }
    }
  }
}

export function StartView({
  canReturnToEditor,
  onReturnToEditor,
  onStartBlank,
  onStartPhoto,
  onImportJsonFile,
  onOpenSettings
}: StartViewProps): ReactElement {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const isDrawingRef = useRef(false);

  const [activeTab, setActiveTab] = useState<LaunchTab>("photo");
  const [customOpen, setCustomOpen] = useState(false);
  const [widthDraft, setWidthDraft] = useState(String(DEFAULT_CHART_SIZE));
  const [heightDraft, setHeightDraft] = useState(String(DEFAULT_CHART_SIZE));
  const [isDragging, setIsDragging] = useState(false);

  const [sandboxTool, setSandboxTool] = useState<SandboxTool>("pencil");
  const [activeCode, setActiveCode] = useState<string>(SANDBOX_SWATCHES[0].code);
  const [sandbox, setSandbox] = useState<SandboxState>(() => ({
    beads: new Map(),
    history: []
  }));
  const [canvasSize, setCanvasSize] = useState({ width: 0, height: 0 });
  const seededRef = useRef(false);

  const activeColor = PALETTE_BY_CODE.get(activeCode) ?? SANDBOX_SWATCHES[0];
  const sandboxCursor = getCanvasCursorValue(sandboxTool, { colorHex: activeColor.hex });

  useEffect(() => {
    const container = containerRef.current;
    if (container === null) {
      return;
    }

    const syncSize = (): void => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width === 0 || height === 0) {
        return;
      }
      setCanvasSize({ width, height });
      if (!seededRef.current) {
        seededRef.current = true;
        setSandbox({
          beads: buildSeededBeads(
            Math.ceil(width / PEGBOARD_STEP),
            Math.ceil(height / PEGBOARD_STEP)
          ),
          history: []
        });
      }
    };

    syncSize();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null || canvasSize.width === 0 || canvasSize.height === 0) {
      return;
    }
    drawPegboardCanvas(canvas, sandbox.beads, canvasSize.width, canvasSize.height);
  }, [sandbox.beads, canvasSize]);

  const customWidth = parseChartDimension(widthDraft);
  const customHeight = parseChartDimension(heightDraft);
  const canCreateCustom = customWidth !== null && customHeight !== null;

  function applySandboxCell(clientX: number, clientY: number, recordHistory: boolean): void {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    const rect = canvas.getBoundingClientRect();
    const column = Math.floor((clientX - rect.left) / PEGBOARD_STEP);
    const row = Math.floor((clientY - rect.top) / PEGBOARD_STEP);
    if (column < 0 || row < 0) {
      return;
    }
    const key = `${column},${row}`;

    if (sandboxTool === "eyedropper") {
      const picked = sandbox.beads.get(key);
      if (picked !== undefined) {
        setActiveCode(picked);
        setSandboxTool("pencil");
      }
      return;
    }

    setSandbox((previous) => {
      const current = previous.beads.get(key);
      const nextValue = sandboxTool === "eraser" ? undefined : activeCode;
      if (current === nextValue) {
        return previous;
      }
      const nextBeads = new Map(previous.beads);
      if (nextValue === undefined) {
        nextBeads.delete(key);
      } else {
        nextBeads.set(key, nextValue);
      }
      return {
        beads: nextBeads,
        history: recordHistory
          ? [...previous.history.slice(-24), new Map(previous.beads)]
          : previous.history
      };
    });
  }

  function handleCanvasPointerDown(event: PointerEvent<HTMLCanvasElement>): void {
    if (event.button !== 0) {
      return;
    }
    isDrawingRef.current = true;
    applySandboxCell(event.clientX, event.clientY, true);
  }

  function handleCanvasPointerMove(event: PointerEvent<HTMLCanvasElement>): void {
    if (!isDrawingRef.current || sandboxTool === "eyedropper") {
      return;
    }
    applySandboxCell(event.clientX, event.clientY, false);
  }

  function handleCanvasPointerUp(): void {
    isDrawingRef.current = false;
  }

  function handleCycleSandboxColor(): void {
    const index = SANDBOX_SWATCHES.findIndex((color) => color.code === activeCode);
    const next = SANDBOX_SWATCHES[(index + 1) % SANDBOX_SWATCHES.length];
    setActiveCode(next.code);
    setSandboxTool("pencil");
  }

  function handleSandboxUndo(): void {
    setSandbox((previous) => {
      const last = previous.history.at(-1);
      if (last === undefined) {
        return previous;
      }
      return {
        beads: last,
        history: previous.history.slice(0, -1)
      };
    });
  }

  function handleCreateCustom(): void {
    if (customWidth === null || customHeight === null) {
      return;
    }
    onStartBlank(customWidth, customHeight);
  }

  function handleDropPhoto(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file !== undefined) {
      onStartPhoto(file);
    }
  }

  function handleTabChange(nextValue: unknown): void {
    if (nextValue === "photo" || nextValue === "blank") {
      setActiveTab(nextValue);
      setCustomOpen(false);
    }
  }

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background"
      ref={containerRef}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) {
          setIsDragging(false);
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDrop={handleDropPhoto}
    >
      <canvas
        aria-hidden="true"
        className="absolute inset-0 size-full touch-none bg-background text-border-strong"
        ref={canvasRef}
        style={{ cursor: sandboxCursor }}
        onPointerCancel={handleCanvasPointerUp}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
      />

      <input
        accept="image/*"
        className="hidden"
        ref={photoInputRef}
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) {
            onStartPhoto(file);
          }
          event.currentTarget.value = "";
        }}
      />
      <input
        accept="application/json,.json"
        className="hidden"
        ref={jsonInputRef}
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) {
            onImportJsonFile(file);
          }
          event.currentTarget.value = "";
        }}
      />

      <FloatingPill className="px-2" side="left">
        <div className="flex items-center gap-2 pr-1">
          <Image
            alt={t("header.logoAlt")}
            className="rounded"
            height={20}
            src={publicPath("/android-chrome-192x192.png")}
            width={20}
          />
          <h1 className="text-[13px] font-semibold text-foreground">{t("meta.title")}</h1>
        </div>
        <Separator orientation="vertical" />
        {canReturnToEditor ? (
          <Button size="sm" variant="ghost" onClick={onReturnToEditor}>
            <ArrowLeftIcon />
            <span>{t("welcome.backToChart")}</span>
          </Button>
        ) : null}
        <Button size="sm" variant="ghost" onClick={() => jsonInputRef.current?.click()}>
          <UploadIcon />
          <span>{t("welcome.importFile")}</span>
        </Button>
      </FloatingPill>

      <FloatingPill side="right">
        <Button
          aria-label={t("settings.open")}
          size="icon"
          variant="ghost"
          onClick={onOpenSettings}
        >
          <SettingsIcon />
        </Button>
      </FloatingPill>

      <main className="pointer-events-none relative z-10 flex min-h-0 flex-1 items-center justify-center overflow-y-auto px-4 py-16 sm:px-6">
        <section
          aria-labelledby="start-card-title"
          className="pointer-events-auto flex w-full max-w-[520px] flex-col gap-4 rounded-[13px] bg-surface p-5 shadow-popover"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2
              className="text-base font-semibold tracking-tight text-foreground"
              id="start-card-title"
            >
              {t("welcome.title")}
            </h2>
            <SegmentedControl value={activeTab} onValueChange={handleTabChange}>
              <SegmentedControlItem value="photo">{t("welcome.photoTab")}</SegmentedControlItem>
              <SegmentedControlItem value="blank">{t("welcome.blankTab")}</SegmentedControlItem>
            </SegmentedControl>
          </div>

          {activeTab === "photo" ? (
            <div
              className={cn(
                "flex h-[196px] flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-5 text-center transition-colors",
                isDragging
                  ? "border-primary bg-primary-soft"
                  : "border-border-strong bg-background"
              )}
            >
              <ImagePlusIcon aria-hidden="true" className="size-5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground">{t("welcome.photoDrop")}</span>
              <Button
                size="md"
                variant="primary"
                onClick={() => photoInputRef.current?.click()}
              >
                {t("welcome.fromImage")}
              </Button>
            </div>
          ) : customOpen ? (
            <form
              className="flex h-[196px] flex-col justify-between rounded-lg border border-border bg-background p-4"
              onSubmit={(event) => {
                event.preventDefault();
                handleCreateCustom();
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  {t("welcome.customSize")}
                </span>
                <Button size="sm" variant="ghost" onClick={() => setCustomOpen(false)}>
                  <ArrowLeftIcon />
                  <span>{t("dialog.back")}</span>
                </Button>
              </div>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <Input
                  aria-label={t("sizeChip.width")}
                  autoFocus
                  className="h-9 bg-surface font-mono"
                  inputMode="numeric"
                  placeholder={t("sizeChip.width")}
                  value={widthDraft}
                  onChange={(event) => setWidthDraft(event.currentTarget.value)}
                />
                <span className="text-xs text-subtle-foreground">×</span>
                <Input
                  aria-label={t("sizeChip.height")}
                  className="h-9 bg-surface font-mono"
                  inputMode="numeric"
                  placeholder={t("sizeChip.height")}
                  value={heightDraft}
                  onChange={(event) => setHeightDraft(event.currentTarget.value)}
                />
              </div>
              <div className="flex justify-end">
                <Button disabled={!canCreateCustom} size="md" type="submit" variant="primary">
                  {t("welcome.create")}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex h-[196px] flex-col justify-center">
              <div
                aria-label={t("sizeChip.aria")}
                className="grid grid-cols-2 gap-2 sm:grid-cols-4"
              >
                {BLANK_PRESETS.map((preset) => (
                  <button
                    className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface font-mono text-xs font-medium text-foreground tabular-nums transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
                    key={preset}
                    type="button"
                    onClick={() => onStartBlank(preset, preset)}
                  >
                    {preset} × {preset}
                  </button>
                ))}
                <button
                  className="flex h-11 cursor-pointer items-center justify-center rounded-lg border border-border bg-surface text-xs font-medium text-foreground transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary"
                  type="button"
                  onClick={() => setCustomOpen(true)}
                >
                  {t("welcome.customSize")}
                </button>
              </div>
            </div>
          )}
        </section>
      </main>

      <FloatingDock aria-label={t("workspace.editorToolsAside")} className="hidden sm:inline-flex">
        <DockToolButton
          active={sandboxTool === "pencil"}
          label={t("workspace.tools.pencil")}
          onClick={() => setSandboxTool("pencil")}
        >
          <PencilIcon />
        </DockToolButton>
        <DockToolButton
          active={sandboxTool === "eraser"}
          label={t("workspace.tools.eraser")}
          onClick={() => setSandboxTool("eraser")}
        >
          <EraserIcon />
        </DockToolButton>
        <DockToolButton
          active={sandboxTool === "eyedropper"}
          label={t("workspace.tools.eyedropper")}
          onClick={() => setSandboxTool("eyedropper")}
        >
          <PipetteIcon />
        </DockToolButton>
        <DockDivider />
        <button
          aria-label={t("workspace.currentColorAria", { code: activeColor.code })}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2 transition-colors hover:bg-muted"
          type="button"
          onClick={handleCycleSandboxColor}
        >
          <BeadSwatch hex={activeColor.hex} />
          <span className="font-mono text-xs font-medium text-foreground">{activeColor.code}</span>
        </button>
        <DockDivider />
        <DockToolButton
          disabled={sandbox.history.length === 0}
          label={t("sidePanels.undo")}
          onClick={handleSandboxUndo}
        >
          <Undo2Icon />
        </DockToolButton>
      </FloatingDock>
    </div>
  );
}
