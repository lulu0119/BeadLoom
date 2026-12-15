import type { BeadColor } from "@beadloom/palettes";

import { buildLegend } from "./build-legend";
import { MAX_PATTERN_SIZE, type PatternCell, type PatternDocument } from "./index";

const DEFAULT_DIVERSITY = 0.6;
const DEFAULT_MIN_DELTA_E = 4;
const DEFAULT_ALPHA_THRESHOLD = 128;
const HISTOGRAM_BINS = 512;
const CIE_EPSILON = 216 / 24389;
const CIE_KAPPA = 24389 / 27;

export type RgbaImageData = {
  width: number;
  height: number;
  data: Uint8ClampedArray;
};

export type ImageProjectionOptions = {
  width: number;
  height: number;
  maxColors: number;
  palette: BeadColor[];
  diversity?: number;
  minDeltaE?: number;
  alphaThreshold?: number;
};

export type ImageProjectionResult = {
  pattern: PatternDocument;
  selectedColors: BeadColor[];
};

type BlockMeansBuffer = {
  rgb: Float32Array;
  opaqueMask: Uint8Array;
  opaqueCount: number;
};

type WeightedColorBuckets = {
  lab: Float32Array;
  weights: Float32Array;
  counts: Float32Array;
  count: number;
};

export function fitPatternDimensions(
  sourceWidth: number,
  sourceHeight: number,
  maxSide: number
): { width: number; height: number } {
  if (!Number.isFinite(sourceWidth) || !Number.isFinite(sourceHeight) || sourceWidth <= 0 || sourceHeight <= 0) {
    throw new Error("Source image dimensions must be positive numbers.");
  }
  if (!Number.isFinite(maxSide) || maxSide < 1) {
    throw new Error("Maximum pattern side must be at least 1.");
  }

  const clampedMaxSide = clamp(Math.round(maxSide), 1, MAX_PATTERN_SIZE);
  if (sourceWidth >= sourceHeight) {
    return {
      width: clampedMaxSide,
      height: clamp(Math.round((sourceHeight / sourceWidth) * clampedMaxSide), 1, MAX_PATTERN_SIZE)
    };
  }

  return {
    width: clamp(Math.round((sourceWidth / sourceHeight) * clampedMaxSide), 1, MAX_PATTERN_SIZE),
    height: clampedMaxSide
  };
}

export function projectImageToPattern(
  source: RgbaImageData,
  options: ImageProjectionOptions
): ImageProjectionResult {
  validateProjectionInputs(source, options);

  const diversity = options.diversity ?? DEFAULT_DIVERSITY;
  const minDeltaE = options.minDeltaE ?? DEFAULT_MIN_DELTA_E;
  const alphaThreshold = options.alphaThreshold ?? DEFAULT_ALPHA_THRESHOLD;

  const blockMeans = computeAreaBlockMeans(source, options.width, options.height, alphaThreshold);
  const totalCells = options.width * options.height;

  if (blockMeans.opaqueCount === 0) {
    const emptyCells: PatternCell[] = Array.from({ length: totalCells }, () => null);
    return {
      pattern: {
        version: 1,
        width: options.width,
        height: options.height,
        cells: emptyCells,
        legend: []
      },
      selectedColors: []
    };
  }

  const buckets = buildWeightedColorBuckets(blockMeans, diversity);
  const candidatePalette = selectBeadPaletteKMedoids(
    buckets,
    options.palette,
    Math.min(options.maxColors, options.palette.length),
    minDeltaE
  );
  const cells = quantizeBlocksToPalette(blockMeans, candidatePalette);
  const legend = buildLegend(cells);
  const paletteByCode = new Map(candidatePalette.map((color) => [color.code, color]));
  const selectedColors = legend.flatMap((entry) => {
    const color = paletteByCode.get(entry.code);
    return color === undefined ? [] : [color];
  });

  return {
    pattern: {
      version: 1,
      width: options.width,
      height: options.height,
      cells,
      legend
    },
    selectedColors
  };
}

function validateProjectionInputs(source: RgbaImageData, options: ImageProjectionOptions): void {
  if (!Number.isInteger(source.width) || !Number.isInteger(source.height) || source.width < 1 || source.height < 1) {
    throw new Error("Source image dimensions must be positive integers.");
  }
  if (source.data.length < source.width * source.height * 4) {
    throw new Error("Source RGBA buffer is smaller than width * height * 4.");
  }
  if (!Number.isInteger(options.width) || !Number.isInteger(options.height) || options.width < 1 || options.height < 1) {
    throw new Error("Pattern dimensions must be positive integers.");
  }
  if (options.width > MAX_PATTERN_SIZE || options.height > MAX_PATTERN_SIZE) {
    throw new Error(`Pattern dimensions must not exceed ${MAX_PATTERN_SIZE} by ${MAX_PATTERN_SIZE}.`);
  }
  if (!Number.isInteger(options.maxColors) || options.maxColors < 1) {
    throw new Error("Maximum color count must be a positive integer.");
  }
  if (options.palette.length === 0) {
    throw new Error("Palette must contain at least one color.");
  }
}

function computeAreaBlockMeans(
  source: RgbaImageData,
  targetWidth: number,
  targetHeight: number,
  alphaThreshold: number
): BlockMeansBuffer {
  const totalCells = targetWidth * targetHeight;
  const rgb = new Float32Array(totalCells * 3);
  const opaqueMask = new Uint8Array(totalCells);
  const { width: sourceWidth, height: sourceHeight, data } = source;
  let opaqueCount = 0;

  for (let row = 0; row < targetHeight; row += 1) {
    const y0 = (row * sourceHeight) / targetHeight;
    const y1 = ((row + 1) * sourceHeight) / targetHeight;
    const pyStart = Math.floor(y0);
    const pyEnd = Math.min(sourceHeight - 1, Math.max(pyStart, Math.ceil(y1) - 1));

    for (let column = 0; column < targetWidth; column += 1) {
      const x0 = (column * sourceWidth) / targetWidth;
      const x1 = ((column + 1) * sourceWidth) / targetWidth;
      const pxStart = Math.floor(x0);
      const pxEnd = Math.min(sourceWidth - 1, Math.max(pxStart, Math.ceil(x1) - 1));

      let totalArea = 0;
      let alphaArea = 0;
      let colorWeight = 0;
      let redSum = 0;
      let greenSum = 0;
      let blueSum = 0;

      for (let py = pyStart; py <= pyEnd; py += 1) {
        const overlapY = Math.min(py + 1, y1) - Math.max(py, y0);
        if (overlapY <= 0) {
          continue;
        }
        const rowOffset = py * sourceWidth;

        for (let px = pxStart; px <= pxEnd; px += 1) {
          const overlapX = Math.min(px + 1, x1) - Math.max(px, x0);
          if (overlapX <= 0) {
            continue;
          }
          const area = overlapX * overlapY;
          const pixelOffset = (rowOffset + px) * 4;
          const alpha = data[pixelOffset + 3];

          totalArea += area;
          alphaArea += alpha * area;

          if (alpha >= alphaThreshold) {
            const weight = area * (alpha / 255);
            colorWeight += weight;
            redSum += data[pixelOffset] * weight;
            greenSum += data[pixelOffset + 1] * weight;
            blueSum += data[pixelOffset + 2] * weight;
          }
        }
      }

      const cellIndex = row * targetWidth + column;
      if (totalArea > 0 && alphaArea / totalArea >= alphaThreshold && colorWeight > 0) {
        opaqueMask[cellIndex] = 1;
        opaqueCount += 1;
        const rgbOffset = cellIndex * 3;
        rgb[rgbOffset] = redSum / colorWeight;
        rgb[rgbOffset + 1] = greenSum / colorWeight;
        rgb[rgbOffset + 2] = blueSum / colorWeight;
      }
    }
  }

  return { rgb, opaqueMask, opaqueCount };
}

function buildWeightedColorBuckets(
  blockMeans: BlockMeansBuffer,
  diversity: number
): WeightedColorBuckets {
  const { rgb, opaqueMask } = blockMeans;
  const totalCells = opaqueMask.length;
  const coarseCounts = new Uint32Array(HISTOGRAM_BINS);

  for (let cellIndex = 0; cellIndex < totalCells; cellIndex += 1) {
    if (opaqueMask[cellIndex] === 0) {
      continue;
    }
    const offset = cellIndex * 3;
    coarseCounts[coarseRgbBin(rgb[offset], rgb[offset + 1], rgb[offset + 2])] += 1;
  }

  const bucketIndexByKey = new Map<number, number>();
  const sumRed: number[] = [];
  const sumGreen: number[] = [];
  const sumBlue: number[] = [];
  const sumWeight: number[] = [];
  const bucketCounts: number[] = [];

  for (let cellIndex = 0; cellIndex < totalCells; cellIndex += 1) {
    if (opaqueMask[cellIndex] === 0) {
      continue;
    }
    const offset = cellIndex * 3;
    const red = rgb[offset];
    const green = rgb[offset + 1];
    const blue = rgb[offset + 2];

    const sampleWeight = coarseCounts[coarseRgbBin(red, green, blue)] ** -diversity;
    const fineRed = clamp(Math.floor(red / 4), 0, 63);
    const fineGreen = clamp(Math.floor(green / 4), 0, 63);
    const fineBlue = clamp(Math.floor(blue / 4), 0, 63);
    const bucketKey = (fineRed << 12) | (fineGreen << 6) | fineBlue;

    const existingIndex = bucketIndexByKey.get(bucketKey);
    if (existingIndex === undefined) {
      bucketIndexByKey.set(bucketKey, bucketCounts.length);
      sumRed.push(red);
      sumGreen.push(green);
      sumBlue.push(blue);
      sumWeight.push(sampleWeight);
      bucketCounts.push(1);
    } else {
      sumRed[existingIndex] += red;
      sumGreen[existingIndex] += green;
      sumBlue[existingIndex] += blue;
      sumWeight[existingIndex] += sampleWeight;
      bucketCounts[existingIndex] += 1;
    }
  }

  const bucketCount = bucketCounts.length;
  const lab = new Float32Array(bucketCount * 3);
  const weights = new Float32Array(bucketCount);
  const counts = new Float32Array(bucketCount);

  for (let index = 0; index < bucketCount; index += 1) {
    const count = bucketCounts[index];
    writeRgbToLab(sumRed[index] / count, sumGreen[index] / count, sumBlue[index] / count, lab, index * 3);
    weights[index] = sumWeight[index];
    counts[index] = count;
  }

  return { lab, weights, counts, count: bucketCount };
}

function selectBeadPaletteKMedoids(
  buckets: WeightedColorBuckets,
  palette: BeadColor[],
  maxColors: number,
  minDeltaE: number
): BeadColor[] {
  const paletteSize = palette.length;
  const bucketCount = buckets.count;
  const beadLab = new Float32Array(paletteSize * 3);

  for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
    const { lightness, greenRed, blueYellow } = palette[beadIndex].lab;
    const offset = beadIndex * 3;
    beadLab[offset] = lightness;
    beadLab[offset + 1] = greenRed;
    beadLab[offset + 2] = blueYellow;
  }

  const distSq = new Float32Array(bucketCount * paletteSize);
  const beadWeightSum = new Float32Array(paletteSize);
  const beadHits = new Float32Array(paletteSize);

  for (let bucketIndex = 0; bucketIndex < bucketCount; bucketIndex += 1) {
    const labOffset = bucketIndex * 3;
    const lValue = buckets.lab[labOffset];
    const aValue = buckets.lab[labOffset + 1];
    const bValue = buckets.lab[labOffset + 2];
    const rowOffset = bucketIndex * paletteSize;

    let nearestBead = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;

    for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
      const beadOffset = beadIndex * 3;
      const dl = lValue - beadLab[beadOffset];
      const da = aValue - beadLab[beadOffset + 1];
      const db = bValue - beadLab[beadOffset + 2];
      const squared = dl * dl + da * da + db * db;
      distSq[rowOffset + beadIndex] = squared;
      if (squared < nearestDistance) {
        nearestDistance = squared;
        nearestBead = beadIndex;
      }
    }

    beadWeightSum[nearestBead] += buckets.weights[bucketIndex];
    beadHits[nearestBead] += buckets.counts[bucketIndex];
  }

  let firstBead = 0;
  let bestImportance = -1;
  for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
    const hits = beadHits[beadIndex];
    if (hits <= 0) {
      continue;
    }
    const importance = beadWeightSum[beadIndex] * hits ** 0.35;
    if (importance > bestImportance) {
      bestImportance = importance;
      firstBead = beadIndex;
    }
  }

  const selectedIndices: number[] = [firstBead];
  const isSelected = new Uint8Array(paletteSize);
  const isTooClose = new Uint8Array(paletteSize);
  isSelected[firstBead] = 1;

  const minDeltaESq = minDeltaE > 0 ? minDeltaE * minDeltaE : 0;
  markNearbyBeads(firstBead, beadLab, paletteSize, minDeltaESq, isTooClose);

  const minErrSq = new Float32Array(bucketCount);
  for (let bucketIndex = 0; bucketIndex < bucketCount; bucketIndex += 1) {
    minErrSq[bucketIndex] = distSq[bucketIndex * paletteSize + firstBead];
  }

  const upperGain = new Float64Array(paletteSize).fill(Number.POSITIVE_INFINITY);
  const evaluatedAtStep = new Int32Array(paletteSize).fill(-1);

  for (let step = 1; step < maxColors; step += 1) {
    let hasUnblockedCandidate = false;
    for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
      if (isSelected[beadIndex] === 0 && isTooClose[beadIndex] === 0) {
        hasUnblockedCandidate = true;
        break;
      }
    }

    let chosenBead = -1;
    let chosenGain = -1;

    while (true) {
      let candidate = -1;
      let highestUpperGain = -1;

      for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
        if (isSelected[beadIndex] === 1 || (hasUnblockedCandidate && isTooClose[beadIndex] === 1)) {
          continue;
        }
        if (upperGain[beadIndex] > highestUpperGain) {
          highestUpperGain = upperGain[beadIndex];
          candidate = beadIndex;
        }
      }

      if (candidate === -1) {
        break;
      }
      if (evaluatedAtStep[candidate] === step) {
        chosenBead = candidate;
        chosenGain = highestUpperGain;
        break;
      }

      upperGain[candidate] = computeCandidateGain(candidate, bucketCount, paletteSize, distSq, minErrSq, buckets.weights);
      evaluatedAtStep[candidate] = step;
    }

    if (chosenBead === -1 || chosenGain <= 1e-6) {
      break;
    }

    selectedIndices.push(chosenBead);
    isSelected[chosenBead] = 1;
    markNearbyBeads(chosenBead, beadLab, paletteSize, minDeltaESq, isTooClose);

    for (let bucketIndex = 0; bucketIndex < bucketCount; bucketIndex += 1) {
      const candidateErr = distSq[bucketIndex * paletteSize + chosenBead];
      if (candidateErr < minErrSq[bucketIndex]) {
        minErrSq[bucketIndex] = candidateErr;
      }
    }
  }

  return selectedIndices.map((index) => palette[index]);
}

function markNearbyBeads(
  selectedBead: number,
  beadLab: Float32Array,
  paletteSize: number,
  minDeltaESq: number,
  isTooClose: Uint8Array
): void {
  if (minDeltaESq <= 0) {
    return;
  }
  const selectedOffset = selectedBead * 3;
  const selL = beadLab[selectedOffset];
  const selA = beadLab[selectedOffset + 1];
  const selB = beadLab[selectedOffset + 2];

  for (let beadIndex = 0; beadIndex < paletteSize; beadIndex += 1) {
    if (isTooClose[beadIndex] === 1) {
      continue;
    }
    const offset = beadIndex * 3;
    const dl = beadLab[offset] - selL;
    const da = beadLab[offset + 1] - selA;
    const db = beadLab[offset + 2] - selB;
    if (dl * dl + da * da + db * db < minDeltaESq) {
      isTooClose[beadIndex] = 1;
    }
  }
}

function computeCandidateGain(
  beadIndex: number,
  bucketCount: number,
  paletteSize: number,
  distSq: Float32Array,
  minErrSq: Float32Array,
  weights: Float32Array
): number {
  let gain = 0;
  for (let bucketIndex = 0; bucketIndex < bucketCount; bucketIndex += 1) {
    const currentErr = minErrSq[bucketIndex];
    const candidateErr = distSq[bucketIndex * paletteSize + beadIndex];
    if (candidateErr < currentErr) {
      gain += weights[bucketIndex] * (currentErr - candidateErr);
    }
  }
  return gain;
}

function quantizeBlocksToPalette(
  blockMeans: BlockMeansBuffer,
  palette: BeadColor[]
): PatternCell[] {
  const paletteSize = palette.length;
  const paletteRed = new Float32Array(paletteSize);
  const paletteGreen = new Float32Array(paletteSize);
  const paletteBlue = new Float32Array(paletteSize);
  const paletteHue = new Float32Array(paletteSize);
  const paletteSaturation = new Float32Array(paletteSize);

  for (let index = 0; index < paletteSize; index += 1) {
    const { red, green, blue } = palette[index].rgb;
    const [hue, saturation] = rgbToHueSaturation(red, green, blue);
    paletteRed[index] = red;
    paletteGreen[index] = green;
    paletteBlue[index] = blue;
    paletteHue[index] = hue;
    paletteSaturation[index] = saturation;
  }

  const totalCells = blockMeans.opaqueMask.length;
  const cells: PatternCell[] = new Array<PatternCell>(totalCells).fill(null);

  for (let cellIndex = 0; cellIndex < totalCells; cellIndex += 1) {
    if (blockMeans.opaqueMask[cellIndex] === 0) {
      continue;
    }
    const offset = cellIndex * 3;
    const red = blockMeans.rgb[offset];
    const green = blockMeans.rgb[offset + 1];
    const blue = blockMeans.rgb[offset + 2];
    const [hue, saturation] = rgbToHueSaturation(red, green, blue);

    let bestIndex = 0;
    let bestScore = Number.POSITIVE_INFINITY;

    for (let paletteIndex = 0; paletteIndex < paletteSize; paletteIndex += 1) {
      const dr = red - paletteRed[paletteIndex];
      const dg = green - paletteGreen[paletteIndex];
      const db = blue - paletteBlue[paletteIndex];
      const rgbDist = Math.sqrt(dr * dr + dg * dg + db * db) / 255;

      const palSat = paletteSaturation[paletteIndex];
      const satDist = Math.abs(saturation - palSat);

      const deltaHue = Math.abs(hue - paletteHue[paletteIndex]);
      const hueArc = Math.min(deltaHue, 1 - deltaHue);
      const hueDist = 4 * saturation * palSat * hueArc;

      const score = rgbDist + satDist + hueDist;
      if (score < bestScore) {
        bestScore = score;
        bestIndex = paletteIndex;
      }
    }

    cells[cellIndex] = palette[bestIndex].code;
  }

  return cells;
}

function coarseRgbBin(red: number, green: number, blue: number): number {
  return clamp(Math.floor(red / 32), 0, 7) * 64 + clamp(Math.floor(green / 32), 0, 7) * 8 + clamp(Math.floor(blue / 32), 0, 7);
}

function rgbToHueSaturation(red: number, green: number, blue: number): [number, number] {
  const r = clamp(red, 0, 255) / 255;
  const g = clamp(green, 0, 255) / 255;
  const b = clamp(blue, 0, 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  const saturation = max > 1e-8 ? delta / max : 0;
  if (delta <= 1e-8) {
    return [0, saturation];
  }

  let hue: number;
  if (max === r) {
    hue = ((g - b) / delta) % 6;
    if (hue < 0) {
      hue += 6;
    }
  } else if (max === g) {
    hue = (b - r) / delta + 2;
  } else {
    hue = (r - g) / delta + 4;
  }

  return [(hue / 6) % 1, saturation];
}

function writeRgbToLab(
  red: number,
  green: number,
  blue: number,
  target: Float32Array,
  offset: number
): void {
  const r = srgbChannelToLinear(clamp(red, 0, 255) / 255);
  const g = srgbChannelToLinear(clamp(green, 0, 255) / 255);
  const b = srgbChannelToLinear(clamp(blue, 0, 255) / 255);

  const fx = labPivot((0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047);
  const fy = labPivot(0.2126729 * r + 0.7151522 * g + 0.072175 * b);
  const fz = labPivot((0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883);

  target[offset] = 116 * fy - 16;
  target[offset + 1] = 500 * (fx - fy);
  target[offset + 2] = 200 * (fy - fz);
}

function srgbChannelToLinear(value: number): number {
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function labPivot(value: number): number {
  return value > CIE_EPSILON ? Math.cbrt(value) : (CIE_KAPPA * value + 16) / 116;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
