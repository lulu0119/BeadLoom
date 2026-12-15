import { defaultPalette, rgbToLab, type BeadColor, type LabColor } from "@beadloom/palettes";
import { nearestLabColor, squaredLabDistance } from "./lab";

export type SourceImage = { width: number; height: number; data: Uint8ClampedArray };

export type ImageConversionOptions = {
  width: number;
  height: number;
  mode: "pixel" | "illustration" | "photo";
  maxColors: number | null;
  removeBackground: boolean;
  denoise: number;
};

type Sample = LabColor | null;

function sampleCell(image: SourceImage, options: ImageConversionOptions, column: number, row: number): Sample {
  const { data, width, height } = image;
  const scaleX = width / options.width;
  const scaleY = height / options.height;
  if (options.mode === "pixel") {
    const index = (Math.floor((row + 0.5) * scaleY) * width + Math.floor((column + 0.5) * scaleX)) * 4;
    if (data[index + 3] < 128) return null;
    return rgbToLab({ red: data[index], green: data[index + 1], blue: data[index + 2] });
  }

  const left = column * scaleX;
  const top = row * scaleY;
  const right = Math.min(width, (column + 1) * scaleX);
  const bottom = Math.min(height, (row + 1) * scaleY);
  let dominant = { red: 0, green: 0, blue: 0, weight: 0 };
  const buckets = options.mode === "illustration" ? new Map<number, typeof dominant>() : null;
  let coverage = 0;
  for (let y = Math.floor(top); y < bottom; y++) {
    const overlapY = Math.min(bottom, y + 1) - Math.max(top, y);
    for (let x = Math.floor(left); x < right; x++) {
      const offset = (y * width + x) * 4;
      const weight = overlapY * (Math.min(right, x + 1) - Math.max(left, x)) * data[offset + 3] / 255;
      if (weight === 0) continue;
      coverage += weight;
      const red = data[offset];
      const green = data[offset + 1];
      const blue = data[offset + 2];
      let bucket = dominant;
      if (buckets) {
        // Group nearby shades so compression noise does not split a flat fill.
        const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
        bucket = buckets.get(key) ?? { red: 0, green: 0, blue: 0, weight: 0 };
        buckets.set(key, bucket);
      }
      bucket.red += red * weight;
      bucket.green += green * weight;
      bucket.blue += blue * weight;
      bucket.weight += weight;
      if (bucket.weight > dominant.weight) dominant = bucket;
    }
  }
  if (coverage < scaleX * scaleY / 2) return null;
  return rgbToLab({
    red: dominant.red / dominant.weight,
    green: dominant.green / dominant.weight,
    blue: dominant.blue / dominant.weight
  });
}

function clearBackground(samples: Sample[], width: number): void {
  const border: number[] = [];
  const counts = new Map<BeadColor, number>();
  let background: BeadColor | undefined;
  for (let i = 0; i < samples.length; i++) {
    if (i >= width && i < samples.length - width && i % width !== 0 && i % width !== width - 1) continue;
    const sample = samples[i];
    if (!sample) continue;
    border.push(i);
    const color = nearestLabColor(sample, defaultPalette);
    const count = (counts.get(color) ?? 0) + 1;
    counts.set(color, count);
    if (!background || count > (counts.get(background) ?? 0)) background = color;
  }
  if (!background) return;
  const reference = background.lab;
  const stack: number[] = [];
  function visit(index: number): void {
    const sample = samples[index];
    if (!sample || squaredLabDistance(sample, reference) > 14 ** 2) return;
    samples[index] = null;
    stack.push(index);
  }
  border.forEach(visit);
  while (stack.length) {
    const index = stack.pop()!;
    if (index % width > 0) visit(index - 1);
    if (index % width < width - 1) visit(index + 1);
    visit(index - width);
    visit(index + width);
  }
}

function matchColors(samples: Sample[], limit: number | null): (BeadColor | null)[] {
  const matches = samples.map((sample) => sample && nearestLabColor(sample, defaultPalette));
  if (limit === null) return matches;
  const counts = new Map<BeadColor, number>();
  for (const match of matches) {
    if (match) counts.set(match, (counts.get(match) ?? 0) + 1);
  }
  if (counts.size <= limit) return matches;

  // Greedily minimize total squared Lab error, weighted by the bead histogram.
  const colors = Array.from(counts.keys());
  const weights = Array.from(counts.values());
  const distances = colors.map((a) => colors.map((b) => squaredLabDistance(a.lab, b.lab)));
  const errors = colors.map(() => Infinity);
  const palette: BeadColor[] = [];
  while (palette.length < limit) {
    let best = 0;
    let minimum = Infinity;
    for (let i = 0; i < colors.length; i++) {
      if (errors[i] === 0) continue;
      let total = 0;
      for (let j = 0; j < colors.length; j++) {
        total += Math.min(errors[j], distances[i][j]) * weights[j];
      }
      if (total < minimum) {
        best = i;
        minimum = total;
      }
    }
    palette.push(colors[best]);
    for (let j = 0; j < colors.length; j++) errors[j] = Math.min(errors[j], distances[best][j]);
  }
  return samples.map((sample) => sample && nearestLabColor(sample, palette));
}

function smoothCell(colors: (BeadColor | null)[], index: number, width: number, strength: number): BeadColor | null {
  const current = colors[index];
  if (!current || strength === 0) return current;
  const counts = new Map<BeadColor, number>();
  const column = index % width;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (column + dx < 0 || column + dx >= width || (dx === 0 && dy === 0)) continue;
      const neighbor = colors[index + dy * width + dx];
      if (!neighbor) continue;
      if (neighbor === current) return current;
      counts.set(neighbor, (counts.get(neighbor) ?? 0) + 1);
    }
  }
  for (const [neighbor, count] of counts) {
    if (count >= 5 && squaredLabDistance(current.lab, neighbor.lab) <= (strength * 0.3) ** 2) return neighbor;
  }
  return current;
}

export function imageToCells(image: SourceImage, options: ImageConversionOptions): (string | null)[] {
  const { width, height, maxColors, removeBackground, denoise } = options;
  if (!Number.isInteger(image.width) || image.width < 1 || !Number.isInteger(image.height) || image.height < 1 ||
      image.data.length !== image.width * image.height * 4) {
    throw new Error("Invalid RGBA image.");
  }
  if ((maxColors !== null && (!Number.isInteger(maxColors) || maxColors < 1)) ||
      !Number.isFinite(denoise) || denoise < 0 || denoise > 100) {
    throw new Error("Invalid color limit or denoise strength.");
  }
  const samples = Array.from({ length: width * height }, (_, index) =>
    sampleCell(image, options, index % width, Math.floor(index / width))
  );
  if (removeBackground) clearBackground(samples, width);
  const colors = matchColors(samples, maxColors);
  return colors.map((_, index) => smoothCell(colors, index, width, denoise)?.code ?? null);
}
