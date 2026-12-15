"use client";

import { useEffect, useMemo, useRef, useState, type DragEvent, type ReactElement } from "react";
import { ArrowLeftIcon, SettingsIcon, UploadIcon } from "lucide-react";
import Image from "next/image";
import { useTranslation } from "react-i18next";
import { defaultPalette } from "@beadloom/palettes";
import { Button, cn, Input, PageHeader, PageShell, Separator } from "@beadloom/ui";
import { publicPath } from "../../../base-path";
import { DEFAULT_CHART_SIZE, parseChartDimension } from "./chart-size";
import { createSampleStrawberryPattern } from "./sample-pattern";

const BLANK_PRESETS: readonly number[] = [32, 48, 64];

export type StartViewProps = {
  canReturnToEditor: boolean;
  onReturnToEditor: () => void;
  onStartBlank: (width: number, height: number) => void;
  onStartPhoto: (file?: File | null) => void;
  onOpenSample: () => void;
  onImportJsonFile: (file: File) => void;
  onOpenSettings: () => void;
};

function SampleThumbnail(): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sample = useMemo(() => createSampleStrawberryPattern(), []);
  const paletteByCode = useMemo(
    () => new Map(defaultPalette.map((color) => [color.code, color])),
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    canvas.width = sample.width;
    canvas.height = sample.height;
    const context = canvas.getContext("2d");
    if (context === null) {
      return;
    }
    context.clearRect(0, 0, sample.width, sample.height);
    for (let row = 0; row < sample.height; row += 1) {
      for (let column = 0; column < sample.width; column += 1) {
        const code = sample.cells[row * sample.width + column];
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
  }, [paletteByCode, sample]);

  return (
    <canvas
      aria-hidden="true"
      className="size-8 shrink-0 rounded bg-background ring-1 ring-border"
      ref={canvasRef}
      style={{ imageRendering: "pixelated" }}
    />
  );
}

export function StartView({
  canReturnToEditor,
  onReturnToEditor,
  onStartBlank,
  onStartPhoto,
  onOpenSample,
  onImportJsonFile,
  onOpenSettings
}: StartViewProps): ReactElement {
  const { t } = useTranslation();
  const photoInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [selectedPreset, setSelectedPreset] = useState<number | "custom">(DEFAULT_CHART_SIZE);
  const [widthDraft, setWidthDraft] = useState(String(DEFAULT_CHART_SIZE));
  const [heightDraft, setHeightDraft] = useState(String(DEFAULT_CHART_SIZE));
  const [isDragging, setIsDragging] = useState(false);

  const resolvedWidth =
    selectedPreset === "custom" ? parseChartDimension(widthDraft) : selectedPreset;
  const resolvedHeight =
    selectedPreset === "custom" ? parseChartDimension(heightDraft) : selectedPreset;
  const canCreateBlank = resolvedWidth !== null && resolvedHeight !== null;

  function handleSelectPreset(preset: number): void {
    setSelectedPreset(preset);
    setWidthDraft(String(preset));
    setHeightDraft(String(preset));
  }

  function handleCreateBlank(): void {
    if (resolvedWidth === null || resolvedHeight === null) {
      return;
    }
    onStartBlank(resolvedWidth, resolvedHeight);
  }

  function handleDropPhoto(event: DragEvent<HTMLDivElement>): void {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file !== undefined) {
      onStartPhoto(file);
    }
  }

  return (
    <PageShell>
      <PageHeader
        left={
          <>
            <div className="flex items-center gap-2">
              <Image
                alt={t("header.logoAlt")}
                className="rounded"
                height={22}
                src={publicPath("/android-chrome-192x192.png")}
                width={22}
              />
              <h1 className="text-[13px] font-semibold text-foreground">{t("meta.title")}</h1>
            </div>
            {canReturnToEditor ? (
              <>
                <Separator orientation="vertical" />
                <Button size="sm" variant="ghost" onClick={onReturnToEditor}>
                  <ArrowLeftIcon />
                  <span>{t("welcome.backToChart")}</span>
                </Button>
              </>
            ) : null}
          </>
        }
        right={
          <>
            <Button size="sm" variant="ghost" onClick={() => jsonInputRef.current?.click()}>
              <UploadIcon />
              <span>{t("welcome.importFile")}</span>
            </Button>
            <Button
              aria-label={t("settings.open")}
              size="icon"
              variant="ghost"
              onClick={onOpenSettings}
            >
              <SettingsIcon />
            </Button>
          </>
        }
      />

      <main className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto p-6 sm:p-8">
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

        <div className="flex w-full max-w-[660px] flex-col gap-5">
          <h2 className="text-xl font-semibold tracking-tight text-foreground">
            {t("welcome.title")}
          </h2>

          <div className="grid gap-4 md:grid-cols-[1.15fr_1fr]">
            <section className="flex flex-col gap-3 rounded-[13px] border border-border bg-surface p-4 shadow-2xs">
              <h3 className="text-xs font-semibold text-foreground">{t("welcome.photoTitle")}</h3>
              <div
                className={cn(
                  "flex min-h-48 flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-4 text-center transition-colors",
                  isDragging
                    ? "border-primary bg-primary-soft"
                    : "border-border-strong bg-background"
                )}
                onDragLeave={() => setIsDragging(false)}
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDragging(true);
                }}
                onDrop={handleDropPhoto}
              >
                <span className="text-xs text-muted-foreground">{t("welcome.photoDrop")}</span>
                <Button
                  size="md"
                  variant="primary"
                  onClick={() => photoInputRef.current?.click()}
                >
                  {t("welcome.fromImage")}
                </Button>
                <span className="font-mono text-[11px] text-subtle-foreground">
                  {t("welcome.photoFormats")}
                </span>
              </div>
            </section>

            <section className="flex flex-col gap-3 rounded-[13px] border border-border bg-surface p-4 shadow-2xs">
              <h3 className="text-xs font-semibold text-foreground">{t("welcome.blankTitle")}</h3>

              <div
                aria-label={t("sizeChip.aria")}
                className="grid grid-cols-2 gap-1.5"
                role="radiogroup"
              >
                {BLANK_PRESETS.map((preset) => {
                  const active = selectedPreset === preset;
                  return (
                    <button
                      aria-checked={active}
                      className={cn(
                        "flex h-11 cursor-pointer items-center justify-center rounded-lg border font-mono text-xs font-medium transition-colors",
                        active
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border bg-surface text-foreground hover:bg-muted"
                      )}
                      key={preset}
                      role="radio"
                      type="button"
                      onClick={() => handleSelectPreset(preset)}
                    >
                      {preset} × {preset}
                    </button>
                  );
                })}
                <button
                  aria-checked={selectedPreset === "custom"}
                  className={cn(
                    "flex h-11 cursor-pointer items-center justify-center rounded-lg border text-xs font-medium transition-colors",
                    selectedPreset === "custom"
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border bg-surface text-foreground hover:bg-muted"
                  )}
                  role="radio"
                  type="button"
                  onClick={() => setSelectedPreset("custom")}
                >
                  {t("welcome.customSize")}
                </button>
              </div>

              {selectedPreset === "custom" ? (
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-1.5">
                  <Input
                    aria-label={t("sizeChip.width")}
                    className="font-mono"
                    inputMode="numeric"
                    placeholder={t("sizeChip.width")}
                    value={widthDraft}
                    onChange={(event) => setWidthDraft(event.currentTarget.value)}
                  />
                  <span className="text-xs text-subtle-foreground">×</span>
                  <Input
                    aria-label={t("sizeChip.height")}
                    className="font-mono"
                    inputMode="numeric"
                    placeholder={t("sizeChip.height")}
                    value={heightDraft}
                    onChange={(event) => setHeightDraft(event.currentTarget.value)}
                  />
                </div>
              ) : null}

              <div className="mt-auto pt-1">
                <Button
                  className="w-full"
                  disabled={!canCreateBlank}
                  size="md"
                  variant="secondary"
                  onClick={handleCreateBlank}
                >
                  {t("welcome.createBlank", {
                    width: resolvedWidth ?? DEFAULT_CHART_SIZE,
                    height: resolvedHeight ?? DEFAULT_CHART_SIZE
                  })}
                </Button>
              </div>
            </section>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2">
            <SampleThumbnail />
            <div className="flex min-w-0 flex-1 items-baseline gap-2 truncate text-xs">
              <span className="font-medium text-foreground">{t("welcome.sampleTitle")}</span>
              <span className="font-mono text-[11px] text-muted-foreground">48 × 48</span>
            </div>
            <Button size="sm" variant="secondary" onClick={onOpenSample}>
              {t("welcome.openSample")}
            </Button>
          </div>
        </div>
      </main>
    </PageShell>
  );
}
