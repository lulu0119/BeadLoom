import type { BeadColor } from "@beadloom/palettes";

export type HueBandId =
  | "neutral"
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "cyanBlue"
  | "purple"
  | "pink";

export type PaletteHueGroup = {
  id: HueBandId;
  colors: BeadColor[];
};

const HUE_BAND_MATCHERS: readonly {
  id: HueBandId;
  matches: (color: BeadColor) => boolean;
}[] = [
  { id: "neutral", matches: (color) => color.hsl.saturation < 14 },
  { id: "red", matches: (color) => color.hsl.hue >= 345 || color.hsl.hue < 15 },
  { id: "orange", matches: (color) => color.hsl.hue >= 15 && color.hsl.hue < 40 },
  { id: "yellow", matches: (color) => color.hsl.hue >= 40 && color.hsl.hue < 70 },
  { id: "green", matches: (color) => color.hsl.hue >= 70 && color.hsl.hue < 170 },
  { id: "cyanBlue", matches: (color) => color.hsl.hue >= 170 && color.hsl.hue < 250 },
  { id: "purple", matches: (color) => color.hsl.hue >= 250 && color.hsl.hue < 300 },
  { id: "pink", matches: (color) => color.hsl.hue >= 300 && color.hsl.hue < 345 }
];

export function groupPaletteByHue(palette: readonly BeadColor[]): PaletteHueGroup[] {
  const remaining = [...palette];
  const groups: PaletteHueGroup[] = [];

  for (const band of HUE_BAND_MATCHERS) {
    const members: BeadColor[] = [];
    for (let index = remaining.length - 1; index >= 0; index -= 1) {
      const candidate = remaining[index]!;
      if (band.matches(candidate)) {
        members.push(candidate);
        remaining.splice(index, 1);
      }
    }
    members.sort((left, right) => right.hsl.lightness - left.hsl.lightness);
    if (members.length > 0) {
      groups.push({ id: band.id, colors: members });
    }
  }

  return groups;
}

export function filterPaletteByQuery(palette: readonly BeadColor[], query: string): BeadColor[] {
  const needle = query.trim().toLowerCase();
  if (needle === "") {
    return [...palette];
  }
  return palette.filter(
    (color) =>
      color.code.toLowerCase().includes(needle) || color.name.toLowerCase().includes(needle)
  );
}
