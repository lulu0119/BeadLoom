"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactElement } from "react";
import {
  fitPatternDimensions,
  MAX_PATTERN_SIZE,
  projectImageToPattern,
  readableTextHexOnBackgroundHex,
  type ImageProjectionResult,
  type PatternDocument
} from "@beadloom/core";
import { defaultPalette, type BeadColor } from "@beadloom/palettes";
import { ImagePlus, Lock, Unlock } from "lucide-react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Field,
  FieldLabel,
  Input,
  cn
} from "@beadloom/ui";
import { decodeImageFile, type DecodedImageFile } from "@/lib/decode-image-file";
import { parseChartDimension } from "./chart-size";

const DEFAULT_MAX_SIDE = 64;
const DEFAULT_MAX_COLORS = 20;
const DEFAULT_DIVERSITY = 0.6;
const DEFAULT_MIN_DELTA_E = 4;
const SIZE_PRESETS: readonly number[] = [32, 64, 96, 128];

export type ImageToPatternDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreatePattern: (pattern: PatternDocument, title: string) => void;
  decodeFile?: (file: File, fallbackTitle: string) => Promise<DecodedImageFile>;
};

function clampPatternDimension(value: number): number {
  return Math.max(1, Math.min(MAX_PATTERN_SIZE, Math.round(value)));
}

function PatternPixelPreview({
  pattern,
  paletteByCode
}: {
  pattern: PatternDocument;
  paletteByCode: Map<string, BeadColor>;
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

  return (
    <canvas
      aria-label={`${pattern.width}x${pattern.height}`}
      className="max-h-64 max-w-full rounded border border-primary/15 shadow-sm"
      ref={canvasRef}
      style={{
        imageRendering: "pixelated",
        aspectRatio: `${pattern.width} / ${pattern.height}`,
        width: pattern.width >= pattern.height ? "100%" : "auto",
        height: pattern.height > pattern.width ? "16rem" : "auto"
      }}
    />
  );
}

export function ImageToPatternDialog({
  open,
  onOpenChange,
  onCreatePattern,
  decodeFile = decodeImageFile
}: ImageToPatternDialogProps): ReactElement {
  const { t } = useTranslation();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [decoded, setDecoded] = useState<DecodedImageFile | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [widthDraft, setWidthDraft] = useState(String(DEFAULT_MAX_SIDE));
  const [heightDraft, setHeightDraft] = useState(String(DEFAULT_MAX_SIDE));
  const [lockAspectRatio, setLockAspectRatio] = useState(true);
  const [maxColors, setMaxColors] = useState(DEFAULT_MAX_COLORS);
  const [diversity, setDiversity] = useState(DEFAULT_DIVERSITY);
  const [minDeltaE, setMinDeltaE] = useState(DEFAULT_MIN_DELTA_E);
  const [decodeError, setDecodeError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const paletteByCode = useMemo(() => new Map(defaultPalette.map((color) => [color.code, color])), []);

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

  const totalBeadCount = (projection?.pattern.legend ?? []).reduce((sum, item) => sum + item.count, 0);

  async function handleSelectFile(file: File): Promise<void> {
    setDecodeError(null);
    try {
      const next = await decodeFile(file, t("library.defaultTitle"));
      const fitted = fitPatternDimensions(next.naturalWidth, next.naturalHeight, DEFAULT_MAX_SIDE);
      setDecoded(next);
      setTitleDraft(next.title);
      setWidthDraft(String(fitted.width));
      setHeightDraft(String(fitted.height));
    } catch {
      setDecodeError(t("imageImport.decodeFailed"));
    }
  }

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
    setHeightDraft(String(clampPatternDimension((parsed * decoded.naturalHeight) / decoded.naturalWidth)));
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
    setWidthDraft(String(clampPatternDimension((parsed * decoded.naturalWidth) / decoded.naturalHeight)));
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
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(780px,92vh)] flex-col sm:max-w-3xl" closeLabel={t("dialog.close")}>
        <DialogHeader>
          <DialogTitle>{t("imageImport.title")}</DialogTitle>
          <DialogDescription>{t("imageImport.description")}</DialogDescription>
        </DialogHeader>

        <input
          accept="image/*"
          className="hidden"
          ref={fileInputRef}
          type="file"
          onChange={async () => {
            const input = fileInputRef.current;
            const file = input?.files?.[0];
            if (file !== undefined) {
              await handleSelectFile(file);
            }
            if (input !== null) {
              input.value = "";
            }
          }}
        />

        <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto md:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-3">
            <div
              className={cn(
                "flex min-h-60 flex-col items-center justify-center rounded-[var(--dialog-inner-radius)] border border-dashed p-4 transition",
                isDragging ? "border-primary bg-primary/10" : "border-primary/25 bg-card/55"
              )}
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
            >
              {projection !== null ? (
                <PatternPixelPreview paletteByCode={paletteByCode} pattern={projection.pattern} />
              ) : (
                <div className="flex flex-col items-center gap-2 text-center">
                  <ImagePlus className="text-muted-foreground size-8" aria-hidden="true" />
                  <p className="text-muted-foreground text-sm">{t("imageImport.dropPrompt")}</p>
                  <Button type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    {t("imageImport.selectFile")}
                  </Button>
                </div>
              )}
            </div>

            {decodeError !== null ? (
              <p className="text-destructive text-xs" role="alert">
                {decodeError}
              </p>
            ) : null}

            {projection !== null ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">
                    {t("imageImport.summary", {
                      width: projection.pattern.width,
                      height: projection.pattern.height,
                      colors: projection.selectedColors.length,
                      beads: totalBeadCount
                    })}
                  </span>
                  <Button size="sm" type="button" variant="outline" onClick={() => fileInputRef.current?.click()}>
                    {t("imageImport.replaceFile")}
                  </Button>
                </div>

                {projection.pattern.legend !== undefined && projection.pattern.legend.length > 0 ? (
                  <div className="flex max-h-24 flex-wrap gap-1.5 overflow-y-auto rounded-[var(--dialog-inner-radius)] border border-primary/15 bg-card/45 p-2">
                    {projection.pattern.legend.map((item) => {
                      const bead = paletteByCode.get(item.code);
                      if (bead === undefined) {
                        return null;
                      }
                      const textHex = readableTextHexOnBackgroundHex(bead.hex);
                      return (
                        <span
                          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-mono text-[11px] font-medium"
                          key={item.code}
                          style={{ backgroundColor: bead.hex, color: textHex }}
                          title={`${bead.code} ${bead.name} (${item.count})`}
                        >
                          <span>{bead.code}</span>
                          <span className="opacity-80">×{item.count}</span>
                        </span>
                      );
                    })}
                  </div>
                ) : null}
              </>
            ) : null}
          </div>

          <div className="flex min-w-0 flex-col gap-3">
            <Field>
              <FieldLabel htmlFor="image-import-title">{t("imageImport.chartTitle")}</FieldLabel>
              <Input
                id="image-import-title"
                placeholder={t("library.defaultTitle")}
                value={titleDraft}
                onChange={(event) => setTitleDraft(event.currentTarget.value)}
              />
            </Field>

            <div className="grid gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">{t("imageImport.gridSize")}</span>
                <Button
                  aria-label={t("imageImport.lockAspect")}
                  aria-pressed={lockAspectRatio}
                  size="sm"
                  type="button"
                  variant={lockAspectRatio ? "secondary" : "ghost"}
                  onClick={() => setLockAspectRatio((previous) => !previous)}
                >
                  {lockAspectRatio ? (
                    <Lock className="mr-1 size-3.5" aria-hidden="true" />
                  ) : (
                    <Unlock className="mr-1 size-3.5" aria-hidden="true" />
                  )}
                  {t("imageImport.lockAspect")}
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field>
                  <FieldLabel htmlFor="image-import-width">{t("sizeChip.width")}</FieldLabel>
                  <Input
                    id="image-import-width"
                    inputMode="numeric"
                    value={widthDraft}
                    onChange={(event) => handleWidthChange(event.currentTarget.value)}
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="image-import-height">{t("sizeChip.height")}</FieldLabel>
                  <Input
                    id="image-import-height"
                    inputMode="numeric"
                    value={heightDraft}
                    onChange={(event) => handleHeightChange(event.currentTarget.value)}
                  />
                </Field>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {SIZE_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    size="sm"
                    type="button"
                    variant="outline"
                    onClick={() => handlePresetSide(preset)}
                  >
                    {preset}
                  </Button>
                ))}
              </div>
            </div>

            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="image-import-max-colors">{t("imageImport.maxColors")}</FieldLabel>
                <span className="font-mono text-xs">{maxColors}</span>
              </div>
              <input
                className="accent-primary w-full"
                id="image-import-max-colors"
                max={48}
                min={2}
                step={1}
                type="range"
                value={maxColors}
                onChange={(event) => setMaxColors(Number(event.currentTarget.value))}
              />
            </Field>

            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="image-import-diversity">{t("imageImport.diversity")}</FieldLabel>
                <span className="font-mono text-xs">{diversity.toFixed(2)}</span>
              </div>
              <input
                className="accent-primary w-full"
                id="image-import-diversity"
                max={1}
                min={0}
                step={0.05}
                type="range"
                value={diversity}
                onChange={(event) => setDiversity(Number(event.currentTarget.value))}
              />
            </Field>

            <Field>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor="image-import-min-delta-e">{t("imageImport.minDeltaE")}</FieldLabel>
                <span className="font-mono text-xs">{minDeltaE.toFixed(1)}</span>
              </div>
              <input
                className="accent-primary w-full"
                id="image-import-min-delta-e"
                max={12}
                min={0}
                step={0.5}
                type="range"
                value={minDeltaE}
                onChange={(event) => setMinDeltaE(Number(event.currentTarget.value))}
              />
            </Field>
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t("dialog.close")}
          </Button>
          <Button disabled={projection === null} type="button" onClick={handleConfirm}>
            {t("imageImport.createChart")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
