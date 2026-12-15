import type { RgbaImageData } from "@beadloom/core";

const MAX_DECODED_IMAGE_SIDE = 1024;

export type DecodedImageFile = {
  image: RgbaImageData;
  naturalWidth: number;
  naturalHeight: number;
  title: string;
};

export function imageTitleFromFilename(fileName: string, fallbackTitle: string): string {
  const trimmed = fileName.trim();
  if (trimmed.length === 0) {
    return fallbackTitle;
  }
  const withoutExtension = trimmed.replace(/\.[^.]+$/, "").trim();
  return withoutExtension.length > 0 ? withoutExtension : fallbackTitle;
}

export async function decodeImageFile(file: File, fallbackTitle: string): Promise<DecodedImageFile> {
  const title = imageTitleFromFilename(file.name, fallbackTitle);

  if (typeof createImageBitmap === "function") {
    const bitmap = await createImageBitmap(file);
    try {
      const image = rasterizeSourceToRgba(bitmap, bitmap.width, bitmap.height);
      return {
        image,
        naturalWidth: bitmap.width,
        naturalHeight: bitmap.height,
        title
      };
    } finally {
      bitmap.close();
    }
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const htmlImage = await loadHtmlImage(objectUrl);
    const naturalWidth = htmlImage.naturalWidth || htmlImage.width;
    const naturalHeight = htmlImage.naturalHeight || htmlImage.height;
    const image = rasterizeSourceToRgba(htmlImage, naturalWidth, naturalHeight);
    return {
      image,
      naturalWidth,
      naturalHeight,
      title
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not decode image file."));
    image.src = src;
  });
}

function rasterizeSourceToRgba(
  source: CanvasImageSource,
  naturalWidth: number,
  naturalHeight: number
): RgbaImageData {
  if (naturalWidth < 1 || naturalHeight < 1) {
    throw new Error("Decoded image has empty dimensions.");
  }

  const longestSide = Math.max(naturalWidth, naturalHeight);
  const scale = longestSide > MAX_DECODED_IMAGE_SIDE ? MAX_DECODED_IMAGE_SIDE / longestSide : 1;
  const targetWidth = Math.max(1, Math.round(naturalWidth * scale));
  const targetHeight = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (context === null) {
    throw new Error("Could not acquire 2D canvas context.");
  }

  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, targetWidth, targetHeight);

  const imageData = context.getImageData(0, 0, targetWidth, targetHeight);
  return {
    width: imageData.width,
    height: imageData.height,
    data: imageData.data
  };
}
