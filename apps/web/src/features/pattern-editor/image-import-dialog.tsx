"use client";

import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import { ImagePlus, Replace } from "lucide-react";
import { useTranslation } from "react-i18next";
import { MAX_PATTERN_SIZE, type ImageConversionOptions, type PatternDocument } from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import { Button, Checkbox, Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@beadloom/ui";
import { DEFAULT_CHART_SIZE, parseChartDimension } from "./chart-size";
import { ChartSizeGroup } from "./chart-size-group";
import { decodeImage, useImagePreview } from "./use-image-preview";

type ImportProps = {
  onClose: () => void;
  onCreate: (pattern: PatternDocument, title: string) => void;
};

type LoadedImage = { source: ImageData; name: string };

export function ImageImportDialog({ onClose, onCreate }: ImportProps): ReactElement {
  const { t } = useTranslation();
  const input = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<LoadedImage | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "invalid">("idle");

  async function load(file: File): Promise<void> {
    if (status === "loading") return;
    setStatus("loading");
    setImage(null);
    try {
      setImage({ source: await decodeImage(file), name: file.name });
      setStatus("idle");
    } catch {
      setStatus("invalid");
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent
        closeLabel={t("dialog.close")}
        className={image ? "max-h-[94dvh] max-w-[94vw] overflow-y-auto sm:max-w-[min(58rem,94vw)]" : ""}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          const file = event.dataTransfer.files[0];
          if (file) void load(file);
        }}
      >
        <DialogHeader>
          <DialogTitle>{t("imageImport.title")}</DialogTitle>
        </DialogHeader>
        <input
          hidden
          ref={input}
          type="file"
          aria-label={t("imageImport.choose")}
          accept="image/png,image/jpeg,image/webp"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) void load(file);
          }}
        />
        {image ? (
          <ConversionForm {...image} onClose={onClose} onCreate={onCreate} onReplace={() => input.current?.click()} />
        ) : (
          <button
            type="button"
            disabled={status === "loading"}
            className="border-primary/40 hover:bg-primary/5 flex min-h-44 flex-col items-center justify-center gap-2 rounded-lg border border-dashed"
            onClick={() => input.current?.click()}
          >
            <ImagePlus className="text-primary size-8" />
            <span className="font-medium">{t(status === "loading" ? "imageImport.loading" : "imageImport.choose")}</span>
            <span className="text-muted-foreground text-xs">PNG · JPEG · WebP</span>
          </button>
        )}
        {status === "invalid" && <p role="alert" className="text-destructive">{t("imageImport.invalid")}</p>}
      </DialogContent>
    </Dialog>
  );
}

function proportionalSize(source: ImageData, dimension: "width" | "height", raw: string): { width: string; height: string } {
  const length = parseChartDimension(raw);
  const scale = (length ?? 0) / source[dimension];
  return {
    width: dimension === "width" ? raw : String(Math.max(1, Math.round(source.width * scale))),
    height: dimension === "height" ? raw : String(Math.max(1, Math.round(source.height * scale)))
  };
}

function ConversionForm({
  source, name, onClose, onCreate, onReplace
}: ImportProps & LoadedImage & { onReplace: () => void }): ReactElement {
  const { t } = useTranslation();
  const [size, setSize] = useState(() =>
    proportionalSize(source, source.width >= source.height ? "width" : "height", String(DEFAULT_CHART_SIZE))
  );
  const [locked, setLocked] = useState(true);
  const [mode, setMode] = useState<ImageConversionOptions["mode"]>("illustration");
  const [limit, setLimit] = useState(16);
  const [denoise, setDenoise] = useState(25);
  const [removeBackground, setRemoveBackground] = useState(false);
  const options = useMemo(() => {
    const width = parseChartDimension(size.width);
    const height = parseChartDimension(size.height);
    if (!width || !height) return null;
    return { width, height, mode, maxColors: limit > 64 ? null : limit, denoise, removeBackground };
  }, [size, mode, limit, denoise, removeBackground]);
  const { pattern, pending } = useImagePreview(source, options);
  const legend = pattern?.legend ?? [];
  const beads = legend.reduce((sum, item) => sum + item.count, 0);

  function changeSize(dimension: "width" | "height", raw: string): void {
    setSize(locked && parseChartDimension(raw) ? proportionalSize(source, dimension, raw) : { ...size, [dimension]: raw });
  }

  return (
    <>
      <div className="grid min-w-0 items-center gap-5 md:grid-cols-[1fr_16rem]">
        <div className="grid min-w-0 grid-cols-2 gap-3">
          <PreviewCanvas title={t("imageImport.original")} source={source} />
          <PreviewCanvas title={t("imageImport.preview")} pattern={pattern} />
          <div className="col-span-2 flex items-center gap-2">
            <span className="text-muted-foreground min-w-0 flex-1 truncate text-xs">{name}</span>
            <Button type="button" size="sm" variant="outline" onClick={onReplace}>
              <Replace />{t("imageImport.replace")}
            </Button>
          </div>
        </div>
        <div className="grid gap-4">
          <div className="grid gap-2">
            <span className="font-medium">{t("sizeChip.aria")}</span>
            <div className="flex flex-wrap items-center gap-3">
              <ChartSizeGroup
                groupLabel={t("sizeChip.aria")}
                widthLabel={t("sizeChip.width")}
                heightLabel={t("sizeChip.height")}
                widthValue={size.width}
                heightValue={size.height}
                onWidthChange={(raw) => changeSize("width", raw)}
                onHeightChange={(raw) => changeSize("height", raw)}
              />
              <label className="flex items-center gap-2 text-xs">
                <Checkbox checked={locked} onCheckedChange={(checked) => {
                  setLocked(checked);
                  if (checked) setSize(proportionalSize(source, "width", size.width));
                }} />
                {t("imageImport.lock")}
              </label>
            </div>
          </div>
          <fieldset>
            <legend className="mb-2 font-medium">{t("imageImport.mode")}</legend>
            <div className="bg-secondary flex rounded-lg p-1">
              {(["pixel", "illustration", "photo"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={mode === value}
                  className="aria-pressed:bg-card aria-pressed:text-primary flex-1 rounded-md px-1 py-2 text-xs font-medium aria-pressed:shadow-sm"
                  onClick={() => setMode(value)}
                >
                  {t(`imageImport.${value}`)}
                </button>
              ))}
            </div>
          </fieldset>
          <label className="grid gap-2">
            <span className="flex justify-between font-medium">
              {t("imageImport.colors")}
              <span className="text-primary tabular-nums">{limit > 64 ? t("imageImport.unlimited") : limit}</span>
            </span>
            <input type="range" className="accent-primary w-full" min={1} max={65} value={limit}
              aria-label={t("imageImport.colors")} onChange={(event) => setLimit(event.currentTarget.valueAsNumber)} />
          </label>
          <label className="grid gap-2">
            <span className="flex justify-between font-medium">
              {t("imageImport.denoise")}
              <span className="text-primary tabular-nums">{denoise}%</span>
            </span>
            <input type="range" className="accent-primary w-full" min={0} max={100} value={denoise}
              aria-label={t("imageImport.denoise")} onChange={(event) => setDenoise(event.currentTarget.valueAsNumber)} />
          </label>
          <label className="flex items-center gap-2">
            <Checkbox checked={removeBackground} onCheckedChange={setRemoveBackground} />
            {t("imageImport.background")}
          </label>
        </div>
      </div>
      <DialogFooter className="flex-row flex-wrap items-center">
        <span role="status" className="mr-auto text-sm tabular-nums">
          {!options ? t("imageImport.sizeError", { max: MAX_PATTERN_SIZE })
            : pending ? t("imageImport.loading")
            : !pattern ? t("imageImport.failed")
            : !beads ? t("imageImport.empty")
            : t("imageImport.summary", { beads, colors: legend.length })}
        </span>
        <Button type="button" variant="ghost" onClick={onClose}>{t("imageImport.cancel")}</Button>
        <Button type="button" disabled={!options || pending || !pattern || !beads}
          onClick={() => { if (pattern) onCreate(pattern, name.replace(/\.[^.]+$/, "")); }}>
          {t("imageImport.create")}
        </Button>
      </DialogFooter>
    </>
  );
}

const palette = new Map(defaultPalette.map((color) => [color.code, color.hex]));

function PreviewCanvas({ title, source, pattern }: {
  title: string;
  source?: ImageData;
  pattern?: PatternDocument | null;
}): ReactElement {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (source) context.putImageData(source, 0, 0);
    if (pattern) {
      pattern.cells.forEach((code, index) => {
        if (!code) return;
        const hex = palette.get(code);
        if (!hex) return;
        context.fillStyle = hex;
        context.fillRect(index % pattern.width, Math.floor(index / pattern.width), 1, 1);
      });
    }
  }, [source, pattern]);

  return (
    <figure className="grid gap-2">
      <figcaption className="text-sm font-medium">{title}</figcaption>
      <div className="aspect-square overflow-hidden rounded-lg border border-primary/10 bg-white"
        style={{ backgroundImage: "repeating-conic-gradient(#eee 0 25%, transparent 0 50%)", backgroundSize: "16px 16px" }}>
        <canvas
          ref={ref}
          role="img"
          aria-label={title}
          width={source?.width ?? pattern?.width ?? 1}
          height={source?.height ?? pattern?.height ?? 1}
          className="size-full object-contain"
          style={{ imageRendering: source ? "auto" : "pixelated" }}
        />
      </div>
    </figure>
  );
}
