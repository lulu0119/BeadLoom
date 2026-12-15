import { convertImageToPattern, type ImageConversionOptions, type PatternDocument } from "@beadloom/core";

export type ConversionRequest = { id: number; options: ImageConversionOptions };
export type ConversionResult = { id: number; pattern: PatternDocument };

let source: ImageData;

self.onmessage = ({ data }: MessageEvent<ImageData | ConversionRequest>): void => {
  if (data instanceof ImageData) {
    source = data;
    return;
  }
  const result: ConversionResult = { id: data.id, pattern: convertImageToPattern(source, data.options) };
  self.postMessage(result);
};
