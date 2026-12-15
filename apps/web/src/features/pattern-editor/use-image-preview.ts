import { useEffect, useRef, useState } from "react";
import { convertImageToPattern, type ImageConversionOptions, type PatternDocument } from "@beadloom/core";
import type { ConversionRequest, ConversionResult } from "./image-conversion.worker";

export async function decodeImage(file: File): Promise<ImageData> {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
    throw new Error("Unsupported image format.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    // Bound the raster sent to the worker, even for full-resolution phone photos.
    const scale = Math.min(1, 2048 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Canvas unavailable.");
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return context.getImageData(0, 0, canvas.width, canvas.height);
  } finally {
    bitmap.close();
  }
}

type Preview = { options: ImageConversionOptions; pattern: PatternDocument | null };

export function useImagePreview(source: ImageData, options: ImageConversionOptions | null): {
  pattern: PatternDocument | null | undefined;
  pending: boolean;
} {
  const worker = useRef<Worker | null>(null);
  const sequence = useRef(0);
  const [preview, setPreview] = useState<Preview | null>(null);

  useEffect(() => {
    if (typeof Worker === "undefined") return;
    let instance: Worker;
    try {
      instance = new Worker(new URL("./image-conversion.worker.ts", import.meta.url), { type: "module" });
    } catch {
      return;
    }
    worker.current = instance;
    instance.onerror = () => {
      instance.terminate();
      worker.current = null;
    };
    instance.postMessage(source);
    return () => {
      instance.terminate();
      worker.current = null;
    };
  }, [source]);

  useEffect(() => {
    if (!options) return;
    const id = ++sequence.current;
    let cancelled = false;
    const convertLocally = (): void => {
      try {
        setPreview({ options, pattern: convertImageToPattern(source, options) });
      } catch {
        setPreview({ options, pattern: null });
      }
    };
    const timeout = window.setTimeout(() => {
      const instance = worker.current;
      if (!instance) return convertLocally();
      instance.onmessage = ({ data }: MessageEvent<ConversionResult>) => {
        if (!cancelled && data.id === id) setPreview({ options, pattern: data.pattern });
      };
      instance.onerror = () => {
        instance.terminate();
        worker.current = null;
        if (!cancelled) convertLocally();
      };
      instance.postMessage({ id, options } satisfies ConversionRequest);
    }, 80);
    return () => {
      window.clearTimeout(timeout);
      cancelled = true;
    };
  }, [source, options]);

  return { pattern: preview?.pattern, pending: preview?.options !== options };
}
