import { buildLegend, type PatternCell, type PatternDocument } from "@beadloom/core";

export function createSampleStrawberryPattern(): PatternDocument {
  const width = 48;
  const height = 48;
  const cells: PatternCell[] = new Array<PatternCell>(width * height).fill(null);
  const centerX = width / 2;

  for (let row = 0; row < height; row += 1) {
    for (let column = 0; column < width; column += 1) {
      const x = (column + 0.5 - centerX) / (width * 0.38);
      const y = (row + 0.5 - height * 0.56) / (height * 0.4);
      const bodyRadius = 1 - Math.max(0, y) * 0.45;
      const distance = x * x + (y < 0 ? y * y * 1.6 : y * y);
      const index = row * width + column;

      if (distance <= bodyRadius * bodyRadius) {
        cells[index] = distance > (bodyRadius * 0.86) ** 2 ? "F7" : "F4";
        if ((row % 5 === 2 && column % 6 === 3) || (row % 5 === 4 && column % 6 === 0)) {
          cells[index] = "A25";
        }
        if (x > -0.55 && x < -0.3 && y > -0.45 && y < -0.1) {
          cells[index] = "F22";
        }
      }

      const leafY = row - height * 0.19;
      const leafX = column + 0.5 - centerX;
      if (Math.abs(leafY) < 3.2 && Math.abs(leafX) < 11 - Math.abs(leafY) * 2.2) {
        cells[index] = Math.abs(leafY) > 2 ? "B12" : "B8";
      }
      if (row < height * 0.19 && row > height * 0.05 && Math.abs(leafX) < 1.2) {
        cells[index] = "B12";
      }
    }
  }

  return {
    version: 1,
    width,
    height,
    cells,
    legend: buildLegend(cells)
  };
}
