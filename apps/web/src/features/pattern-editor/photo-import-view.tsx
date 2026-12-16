"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactElement,
  type WheelEvent
} from "react";
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  ImagePlusIcon,
  LockIcon,
  LockOpenIcon,
  MoveHorizontalIcon,
  SettingsIcon
} from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  fitPatternDimensions,
  MAX_PATTERN_SIZE,
  projectImageToPattern,
  type ImageProjectionResult,
  type PatternDocument
} from "@beadloom/core";
import { defaultPalette, type BeadColor } from "@beadloom/palettes";
import {
  Button,
  cn,
  Field,
  FieldLabel,
  Input,
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
  PageHeader,
  PageShell,
  PanelSection,
  SegmentedControl,
  SegmentedControlItem,
  Separator,
  Slider
} from "@beadloom/ui";
import { decodeImageFile, type DecodedImageFile } from "@/lib/decode-image-file";
import { parseChartDimension } from "./chart-size";

const DEFAULT_MAX_SIDE = 48;
const DEFAULT_MAX_COLORS = 16;
const DEFAULT_DIVERSITY = 0.6;
const DEFAULT_MIN_DELTA_E = 4;
const SIZE_PRESETS: readonly number[] = [32, 48, 64, 96];
const MIN_PREVIEW_ZOOM = 0.25;
const MAX_PREVIEW_ZOOM = 8;

type PreviewMode = "chart" | "original" | "split";

function clampPreviewZoom(value: number): number {
  return Math.min(MAX_PREVIEW_ZOOM, Math.max(MIN_PREVIEW_ZOOM, Math.round(value * 100) / 100));
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function computeFittedFrame(
  pattern: Pick<PatternDocument, "width" | "height">,
  stageWidth: number,
  stageHeight: number
): { width: number; height: number } {
  const availableWidth = Math.max(160, stageWidth - 48);
  const availableHeight = Math.max(160, stageHeight - 48);
  const scale = Math.min(availableWidth / pattern.width, availableHeight / pattern.height);
  return {
    width: Math.max(1, pattern.width * scale),
    height: Math.max(1, pattern.height * scale)
  };
}

export type PhotoImportViewProps = {
  initialFile: File | null;
  onBack: () => void;
  onCreatePattern: (pattern: PatternDocument, title: string) => void;
  onOpenSettings: () => void;
  decodeFile?: (file: File, fallbackTitle: string) => Promise<DecodedImageFile>;
};

function clampPatternDimension(value: number): number {
  return Math.max(1, Math.min(MAX_PATTERN_SIZE, Math.round(value)));
}

function PatternPreviewCanvas({
  pattern,
  paletteByCode,
  frameSize
}: {
  pattern: PatternDocument;
  paletteByCode: Map<string, BeadColor>;
  frameSize?: { width: number; height: number };
}): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    canvas.width = pattern.width;
    canvas.height = pattern.height;
    const context = canvas.getContext("2d");
    if (context === null) {
      return;
    }
    context.clearRect(0, 0, pattern.width, pattern.height);
    for (let row = 0; row < pattern.height; row += 1) {
      for (let column = 0; column < pattern.width; column += 1) {
        const code = pattern.cells[row * pattern.width + column];
        if (code === null) {
          continue;
        }
        const bead = paletteByCode.get(code);
        if (bead === undefined) {
          continue;
        }
        context.fillStyle = bead.hex;
        context.fillRect(column, row, 1, 1);
      }
    }
  }, [paletteByCode, pattern]);

  if (frameSize === undefined) {
    return (
      <canvas
        aria-label={`${pattern.width} × ${pattern.height}`}
        className="block size-full bg-surface"
        ref={canvasRef}
        style={{ imageRendering: "pixelated" }}
      />
    );
  }

  return (
    <canvas
      aria-label={`${pattern.width} × ${pattern.height}`}
      className="m-auto block shrink-0 rounded-lg bg-surface shadow-canvas"
      ref={canvasRef}
      style={{
        imageRendering: "pixelated",
        width: frameSize.width,
        height: frameSize.height
      }}
    />
  );
}

function SplitComparePreview({
  pattern,
  paletteByCode,
  sourcePreviewUrl,
  alt,
  sliderAriaLabel,
  frameSize
}: {
  pattern: PatternDocument;
  paletteByCode: Map<string, BeadColor>;
  sourcePreviewUrl: string;
  alt: string;
  sliderAriaLabel: string;
  frameSize: { width: number; height: number };
}): ReactElement {
  const frameRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const [splitPercent, setSplitPercent] = useState(50);

  function updateSplitFromClientX(clientX: number): void {
    const frame = frameRef.current;
    if (frame === null) {
      return;
    }
    const rect = frame.getBoundingClientRect();
    if (rect.width <= 0) {
      return;
    }
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(4, Math.min(96, ratio)));
  }

  function handlePointerDown(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) {
      return;
    }
    draggingRef.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    updateSplitFromClientX(event.clientX);
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current) {
      return;
    }
    updateSplitFromClientX(event.clientX);
  }

  function handlePointerUp(event: PointerEvent<HTMLDivElement>): void {
    if (!draggingRef.current) {
      return;
    }
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture?.(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      setSplitPercent((previous) => Math.max(4, previous - 5));
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      setSplitPercent((previous) => Math.min(96, previous + 5));
    }
  }

  return (
    <div
      aria-label={sliderAriaLabel}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={Math.round(splitPercent)}
      className="relative m-auto shrink-0 cursor-ew-resize overflow-hidden rounded-lg bg-surface shadow-canvas outline-none select-none touch-none focus-visible:ring-2 focus-visible:ring-primary/50"
      ref={frameRef}
      role="slider"
      style={{ width: frameSize.width, height: frameSize.height }}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerCancel={handlePointerUp}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      <PatternPreviewCanvas paletteByCode={paletteByCode} pattern={pattern} />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--canvas-grid-minor) 1px, transparent 1px), linear-gradient(to bottom, var(--canvas-grid-minor) 1px, transparent 1px)",
          backgroundSize: `${100 / pattern.width}% ${100 / pattern.height}%`
        }}
      />
      <img
        alt={alt}
        className="pointer-events-none absolute inset-0 size-full object-fill"
        draggable={false}
        src={sourcePreviewUrl}
        style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-surface shadow-xs"
        style={{ left: `${splitPercent}%` }}
      >
        <span className="absolute top-1/2 left-1/2 flex size-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-foreground text-surface shadow-toolbar">
          <MoveHorizontalIcon className="size-3.5" />
        </span>
      </div>
    </div>
  );
}

export function PhotoImportView({
  initialFile,
  onBack,
  onCreatePattern,
  onOpenSettings,
  decodeFile = decodeImageFile
}: PhotoImportViewProps): ReactElement {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [decoded, setDecoded] = useState<DecodedImageFile | null>(null);
  const [sourceFileName, setSourceFileName] = useState<string | null>(null);
  const [sourcePreviewUrl, setSourcePreviewUrl] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>("chart");
  const [stageSize, setStageSize] = useState({ width: 640, height: 480 });
  const [previewZoom, setPreviewZoom] = useState(1);
  const [titleDraft, setTitleDraft] = useState("");
  const [widthDraft, setWidthDraft] = useState(String(DEFAULT_MAX_SIDE));
  const [heightDraft, setHeightDraft] = useState(String(DEFAULT_MAX_SIDE));
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const [maxColors, setMaxColors] = useState(DEFAULT_MAX_COLORS);
  const [diversity, setDiversity] = useState(DEFAULT_DIVERSITY);
  const [minDeltaE, setMinDeltaE] = useState(DEFAULT_MIN_DELTA_E);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const paletteByCode = useMemo(
    () => new Map(defaultPalette.map((color) => [color.code, color])),
    []
  );

  const handleSelectFile = useCallback(
    async (file: File): Promise<void> => {
      setDecodeError(null);
      try {
        const next = await decodeFile(file, t("library.defaultTitle"));
        const fitted = fitPatternDimensions(next.naturalWidth, next.naturalHeight, DEFAULT_MAX_SIDE);
        setDecoded(next);
        setSourceFileName(file.name);
        setTitleDraft(next.title);
        setWidthDraft(String(fitted.width));
        setHeightDraft(String(fitted.height));
        setPreviewZoom(1);
        if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          setSourcePreviewUrl((previous) => {
            if (previous !== null) {
              URL.revokeObjectURL(previous);
            }
            return URL.createObjectURL(file);
          });
        }
      } catch {
        setDecodeError(t("imageImport.decodeFailed"));
      }
    },
    [decodeFile, t]
  );

  useEffect(() => {
    if (initialFile === null) {
      return;
    }
    let cancelled = false;
    void decodeFile(initialFile, t("library.defaultTitle"))
      .then((next) => {
        if (cancelled) {
          return;
        }
        const fitted = fitPatternDimensions(next.naturalWidth, next.naturalHeight, DEFAULT_MAX_SIDE);
        setDecodeError(null);
        setDecoded(next);
        setSourceFileName(initialFile.name);
        setTitleDraft(next.title);
        setWidthDraft(String(fitted.width));
        setHeightDraft(String(fitted.height));
        setPreviewZoom(1);
        if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
          setSourcePreviewUrl((previous) => {
            if (previous !== null) {
              URL.revokeObjectURL(previous);
            }
            return URL.createObjectURL(initialFile);
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDecodeError(t("imageImport.decodeFailed"));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [decodeFile, initialFile, t]);

  useEffect(() => {
    return () => {
      if (sourcePreviewUrl !== null && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
        URL.revokeObjectURL(sourcePreviewUrl);
      }
    };
  }, [sourcePreviewUrl]);

  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null) {
      return;
    }
    const updateSize = (): void => {
      if (stage.clientWidth > 0 && stage.clientHeight > 0) {
        setStageSize({ width: stage.clientWidth, height: stage.clientHeight });
      }
    };
    updateSize();
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(stage);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    function handleKeyDown(event: globalThis.KeyboardEvent): void {
      if (isEditableTarget(event.target) || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (event.key === "0") {
        setPreviewZoom(1);
      } else if (event.key === "=" || event.key === "+") {
        setPreviewZoom((previous) => clampPreviewZoom(previous * 1.25));
      } else if (event.key === "-") {
        setPreviewZoom((previous) => clampPreviewZoom(previous / 1.25));
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const targetSize = useMemo(() => {
    const width = parseChartDimension(widthDraft);
    const height = parseChartDimension(heightDraft);
    if (width === null || height === null) {
      return null;
    }
    return { width, height };
  }, [heightDraft, widthDraft]);

  const projection = useMemo<ImageProjectionResult | null>(() => {
    if (decoded === null || targetSize === null) {
      return null;
    }
    return projectImageToPattern(decoded.image, {
      width: targetSize.width,
      height: targetSize.height,
      maxColors,
      palette: defaultPalette,
      diversity,
      minDeltaE
    });
  }, [decoded, diversity, maxColors, minDeltaE, targetSize]);

  const sortedLegend = useMemo(
    () => [...(projection?.pattern.legend ?? [])].sort((left, right) => right.count - left.count),
    [projection]
  );
  const totalBeadCount = useMemo(
    () => sortedLegend.reduce((sum, item) => sum + item.count, 0),
    [sortedLegend]
  );

  const activePresetValue = useMemo(() => {
    if (targetSize === null) {
      return "";
    }
    const maxSide = Math.max(targetSize.width, targetSize.height);
    return SIZE_PRESETS.includes(maxSide) ? String(maxSide) : "";
  }, [targetSize]);

  function handlePresetSide(maxSide: number): void {
    if (decoded === null) {
      setWidthDraft(String(maxSide));
      setHeightDraft(String(maxSide));
      return;
    }
    const fitted = fitPatternDimensions(decoded.naturalWidth, decoded.naturalHeight, maxSide);
    setWidthDraft(String(fitted.width));
    setHeightDraft(String(fitted.height));
  }

  function handleWidthChange(value: string): void {
    setWidthDraft(value);
    if (!lockAspectRatio || decoded === null) {
      return;
    }
    const parsed = parseChartDimension(value);
    if (parsed === null) {
      return;
    }
    setHeightDraft(
      String(clampPatternDimension((parsed * decoded.naturalHeight) / decoded.naturalWidth))
    );
  }

  function handleHeightChange(value: string): void {
    setHeightDraft(value);
    if (!lockAspectRatio || decoded === null) {
      return;
    }
    const parsed = parseChartDimension(value);
    if (parsed === null) {
      return;
    }
    setWidthDraft(
      String(clampPatternDimension((parsed * decoded.naturalWidth) / decoded.naturalHeight))
    );
  }

  function handleDrop(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file !== undefined) {
      void handleSelectFile(file);
    }
  }

  function handleConfirm(): void {
    if (projection === null) {
      return;
    }
    const resolvedTitle = titleDraft.trim().length > 0 ? titleDraft.trim() : t("library.defaultTitle");
    onCreatePattern(projection.pattern, resolvedTitle);
  }

  function handleStageWheel(event: WheelEvent<HTMLDivElement>): void {
    if (projection === null || event.deltaY === 0) {
      return;
    }
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.12 : 1 / 1.12;
    setPreviewZoom((previous) => clampPreviewZoom(previous * factor));
  }

  const scaledFrameSize = useMemo(() => {
    if (projection === null) {
      return null;
    }
    const base = computeFittedFrame(projection.pattern, stageSize.width, stageSize.height);
    return {
      width: Math.max(1, Math.round(base.width * previewZoom)),
      height: Math.max(1, Math.round(base.height * previewZoom))
    };
  }, [previewZoom, projection, stageSize.height, stageSize.width]);

  const zoomLabel = previewZoom === 1 ? t("workspace.zoomFit") : `${Math.round(previewZoom * 100)}%`;

  return (
    <PageShell>
      <PageHeader
        left={
          <>
            <Button size="sm" variant="ghost" onClick={onBack}>
              <ArrowLeftIcon />
              <span>{t("dialog.back")}</span>
            </Button>
            <Separator orientation="vertical" />
            <h1 className="text-[13px] font-semibold text-foreground">{t("imageImport.title")}</h1>
          </>
        }
        right={
          <Button
            aria-label={t("settings.open")}
            size="icon"
            variant="ghost"
            onClick={onOpenSettings}
          >
            <SettingsIcon />
          </Button>
        }
      />

      <input
        accept="image/*"
        className="hidden"
        ref={fileInputRef}
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) {
            void handleSelectFile(file);
          }
          event.currentTarget.value = "";
        }}
      />

      <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[minmax(0,1fr)_312px]">
        <section className="flex min-h-0 flex-col gap-3 p-4 md:px-6 md:py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              {decoded !== null ? (
                <>
                  <span className="max-w-56 truncate font-medium text-foreground">
                    {sourceFileName ?? decoded.title}
                  </span>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <ImagePlusIcon />
                    <span>{t("imageImport.replaceFile")}</span>
                  </Button>
                </>
              ) : null}
            </div>
            {projection !== null ? (
              <div className="flex items-center gap-2">
                <Menu>
                  <MenuTrigger
                    aria-label={t("workspace.chartZoom")}
                    className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-md px-2 text-xs font-medium text-muted-foreground tabular-nums transition-colors hover:bg-muted hover:text-foreground"
                  >
                    <span>{zoomLabel}</span>
                    <ChevronDownIcon className="size-3" />
                  </MenuTrigger>
                  <MenuPopup align="end">
                    <MenuItem onClick={() => setPreviewZoom((previous) => clampPreviewZoom(previous * 1.25))}>
                      <span>{t("workspace.zoomIn")}</span>
                      <span className="ml-auto pl-4 font-mono text-[11px] text-subtle-foreground">+</span>
                    </MenuItem>
                    <MenuItem onClick={() => setPreviewZoom((previous) => clampPreviewZoom(previous / 1.25))}>
                      <span>{t("workspace.zoomOut")}</span>
                      <span className="ml-auto pl-4 font-mono text-[11px] text-subtle-foreground">−</span>
                    </MenuItem>
                    <MenuSeparator />
                    <MenuItem onClick={() => setPreviewZoom(1)}>
                      <span>{t("workspace.zoomFit")}</span>
                      <span className="ml-auto pl-4 font-mono text-[11px] text-subtle-foreground">0</span>
                    </MenuItem>
                  </MenuPopup>
                </Menu>
                <SegmentedControl
                  value={previewMode}
                  onValueChange={(value) => setPreviewMode(value as PreviewMode)}
                >
                  <SegmentedControlItem value="chart">
                    {t("imageImport.previewChart")}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="original">
                    {t("imageImport.previewOriginal")}
                  </SegmentedControlItem>
                  <SegmentedControlItem value="split">
                    {t("imageImport.previewSplit")}
                  </SegmentedControlItem>
                </SegmentedControl>
              </div>
            ) : null}
          </div>

          <div
            className={cn(
              "relative flex min-h-60 flex-1 overflow-auto rounded-[13px] border bg-surface p-6 transition-colors",
              isDragging ? "border-primary bg-primary-soft" : "border-border"
            )}
            data-testid="photo-preview-stage"
            ref={stageRef}
            onDragLeave={() => setIsDragging(false)}
            onDragOver={(event) => {
              event.preventDefault();
              setIsDragging(true);
            }}
            onDrop={handleDrop}
            onWheel={handleStageWheel}
          >
            {projection !== null && scaledFrameSize !== null ? (
              previewMode === "original" && sourcePreviewUrl !== null ? (
                <img
                  alt={titleDraft}
                  className="m-auto block shrink-0 rounded-lg object-fill shadow-canvas select-none"
                  draggable={false}
                  src={sourcePreviewUrl}
                  style={{ width: scaledFrameSize.width, height: scaledFrameSize.height }}
                />
              ) : previewMode === "split" && sourcePreviewUrl !== null ? (
                <SplitComparePreview
                  alt={titleDraft}
                  frameSize={scaledFrameSize}
                  paletteByCode={paletteByCode}
                  pattern={projection.pattern}
                  sliderAriaLabel={t("imageImport.splitSliderAria")}
                  sourcePreviewUrl={sourcePreviewUrl}
                />
              ) : (
                <PatternPreviewCanvas
                  frameSize={scaledFrameSize}
                  paletteByCode={paletteByCode}
                  pattern={projection.pattern}
                />
              )
            ) : (
              <div className="m-auto flex flex-col items-center gap-2.5 text-center">
                <ImagePlusIcon className="size-7 text-muted-foreground" />
                <p className="text-xs text-muted-foreground">{t("imageImport.dropPrompt")}</p>
                <Button size="md" variant="primary" onClick={() => fileInputRef.current?.click()}>
                  {t("imageImport.selectFile")}
                </Button>
              </div>
            )}
          </div>

          {decodeError !== null ? (
            <p className="text-xs text-destructive" role="alert">
              {decodeError}
            </p>
          ) : null}
        </section>

        <aside className="flex min-h-0 flex-col border-t border-border bg-surface md:border-t-0 md:border-l">
          <div className="min-h-0 flex-1 overflow-y-auto">
            <PanelSection>
              <Field>
                <FieldLabel htmlFor="photo-import-title">{t("imageImport.chartTitle")}</FieldLabel>
                <Input
                  id="photo-import-title"
                  placeholder={t("library.defaultTitle")}
                  value={titleDraft}
                  onChange={(event) => setTitleDraft(event.currentTarget.value)}
                />
              </Field>
            </PanelSection>

            <PanelSection title={t("imageImport.gridSize")}>
              <SegmentedControl
                className="w-full"
                value={activePresetValue}
                onValueChange={(value) => {
                  const parsed = Number(value);
                  if (Number.isFinite(parsed)) {
                    handlePresetSide(parsed);
                  }
                }}
              >
                {SIZE_PRESETS.map((preset) => (
                  <SegmentedControlItem key={preset} value={String(preset)}>
                    {preset}
                  </SegmentedControlItem>
                ))}
              </SegmentedControl>

              <div className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-1.5">
                <Input
                  aria-label={t("sizeChip.width")}
                  className="font-mono"
                  inputMode="numeric"
                  value={widthDraft}
                  onChange={(event) => handleWidthChange(event.currentTarget.value)}
                />
                <span className="text-xs text-subtle-foreground">×</span>
                <Input
                  aria-label={t("sizeChip.height")}
                  className="font-mono"
                  inputMode="numeric"
                  value={heightDraft}
                  onChange={(event) => handleHeightChange(event.currentTarget.value)}
                />
                <Button
                  aria-label={t("imageImport.lockAspect")}
                  aria-pressed={lockAspectRatio}
                  className={cn(lockAspectRatio && "bg-primary-soft text-primary")}
                  size="icon"
                  variant="ghost"
                  onClick={() => setLockAspectRatio((previous) => !previous)}
                >
                  {lockAspectRatio ? <LockIcon /> : <LockOpenIcon />}
                </Button>
              </div>
            </PanelSection>

            <PanelSection title={t("imageImport.colorParams")}>
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{t("imageImport.maxColors")}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {t("imageImport.maxColorsUnit", { count: maxColors })}
                  </span>
                </div>
                <Slider
                  max={48}
                  min={2}
                  step={1}
                  thumbLabel={t("imageImport.maxColors")}
                  value={maxColors}
                  onValueChange={(value) => setMaxColors(Array.isArray(value) ? value[0]! : value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{t("imageImport.diversity")}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {diversity.toFixed(2)}
                  </span>
                </div>
                <Slider
                  max={1}
                  min={0}
                  step={0.05}
                  thumbLabel={t("imageImport.diversity")}
                  value={diversity}
                  onValueChange={(value) => setDiversity(Array.isArray(value) ? value[0]! : value)}
                />
              </div>

              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-foreground">{t("imageImport.minDeltaE")}</span>
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {minDeltaE.toFixed(1)}
                  </span>
                </div>
                <Slider
                  max={12}
                  min={0}
                  step={0.5}
                  thumbLabel={t("imageImport.minDeltaE")}
                  value={minDeltaE}
                  onValueChange={(value) => setMinDeltaE(Array.isArray(value) ? value[0]! : value)}
                />
              </div>
            </PanelSection>

            {projection !== null ? (
              <PanelSection
                meta={t("imageImport.summary", {
                  colors: sortedLegend.length,
                  beads: totalBeadCount.toLocaleString()
                })}
                title={t("imageImport.actualColors")}
              >
                <div className="flex max-h-32 flex-wrap gap-1.5 overflow-y-auto">
                  {sortedLegend.map((item) => {
                    const bead = paletteByCode.get(item.code);
                    if (bead === undefined) {
                      return null;
                    }
                    return (
                      <span
                        className="inline-flex h-5.5 items-center gap-1 rounded bg-muted pr-1.5 pl-1 font-mono text-[11px] text-muted-foreground"
                        key={item.code}
                      >
                        <span
                          className="size-3 rounded-full ring-1 ring-inset ring-black/15"
                          style={{ backgroundColor: bead.hex }}
                        />
                        <span>
                          {bead.code} ×{item.count}
                        </span>
                      </span>
                    );
                  })}
                </div>
              </PanelSection>
            ) : null}
          </div>

          <div className="shrink-0 border-t border-border p-3">
            <Button
              className="h-9 w-full"
              disabled={projection === null}
              size="md"
              variant="primary"
              onClick={handleConfirm}
            >
              {t("imageImport.createChart")}
            </Button>
          </div>
        </aside>
      </div>
    </PageShell>
  );
}
