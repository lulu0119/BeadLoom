import type { BeadColor, LabColor } from "@beadloom/palettes";

export function squaredLabDistance(a: LabColor, b: LabColor): number {
  return (a.lightness - b.lightness) ** 2 + (a.greenRed - b.greenRed) ** 2 + (a.blueYellow - b.blueYellow) ** 2;
}

export function nearestLabColor(source: LabColor, palette: BeadColor[]): BeadColor {
  let nearest = palette[0];
  let minimum = Infinity;
  for (const color of palette) {
    const distance = squaredLabDistance(source, color.lab);
    if (distance < minimum) {
      nearest = color;
      minimum = distance;
    }
  }
  return nearest;
}
