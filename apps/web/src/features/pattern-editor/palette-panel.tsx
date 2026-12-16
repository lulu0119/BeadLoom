"use client";

import { useMemo, useState, type ReactElement } from "react";
import { ArrowLeftRightIcon, EllipsisIcon, Trash2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { PatternLegendItem } from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import {
  BeadSwatch,
  Button,
  cn,
  Menu,
  MenuItem,
  MenuPopup,
  MenuTrigger,
  ScrollArea,
  SearchInput
} from "@beadloom/ui";
import { filterPaletteByQuery, groupPaletteByHue } from "./palette-organization";

type PalettePanelContentProps = {
  activeColor: string;
  legend: PatternLegendItem[];
  paletteByCode: Map<string, { hex: string }>;
  onSelectColor: (code: string) => void;
  onReplaceColor: (fromCode: string, count: number) => void;
  onDeleteColor: (fromCode: string, count: number) => void;
};

export function PalettePanelContent({
  activeColor,
  legend,
  paletteByCode,
  onSelectColor,
  onReplaceColor,
  onDeleteColor
}: PalettePanelContentProps): ReactElement {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const hueGroups = useMemo(() => groupPaletteByHue(defaultPalette), []);
  const filteredColors = useMemo(() => filterPaletteByQuery(defaultPalette, query), [query]);

  const sortedLegend = useMemo(
    () => [...legend].sort((left, right) => right.count - left.count),
    [legend]
  );
  const totalBeads = useMemo(
    () => sortedLegend.reduce((sum, item) => sum + item.count, 0),
    [sortedLegend]
  );

  const isSearching = query.trim().length > 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <section aria-label={t("sidePanels.legendAria")} className="shrink-0 border-b border-border pb-2">
        <div className="flex h-8 items-center justify-between px-3 pt-1">
          <h2 className="text-[11px] font-semibold leading-4 text-foreground">
            {t("sidePanels.usedInChart")}
          </h2>
          {sortedLegend.length > 0 ? (
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {t("workspace.chartStats", {
                colors: sortedLegend.length,
                beads: totalBeads.toLocaleString()
              })}
            </span>
          ) : null}
        </div>

        {sortedLegend.length === 0 ? (
          <p className="px-3 py-1.5 text-[11px] text-subtle-foreground">
            {t("sidePanels.usedEmpty")}
          </p>
        ) : (
          <ScrollArea className="max-h-48 flex-none">
            <div className="flex flex-col px-1.5">
              {sortedLegend.map((item) => {
                const hex = paletteByCode.get(item.code)?.hex ?? "#ffffff";
                const isActive = activeColor === item.code;
                return (
                  <div
                    className={cn(
                      "group grid h-7 grid-cols-[18px_1fr_auto_24px] items-center gap-2 rounded-md px-1.5 transition-colors",
                      isActive ? "bg-muted font-medium" : "hover:bg-accent"
                    )}
                    key={item.code}
                  >
                    <button
                      aria-label={t("sidePanels.legendSelect", { code: item.code, count: item.count })}
                      aria-pressed={isActive}
                      className="col-span-3 flex min-w-0 cursor-pointer items-center gap-2 text-left outline-none"
                      type="button"
                      onClick={() => onSelectColor(item.code)}
                    >
                      <BeadSwatch hex={hex} size="sm" />
                      <span className="truncate font-mono text-[11px] font-medium text-foreground">
                        {item.code}
                      </span>
                      <span className="ml-auto font-mono text-[11px] text-muted-foreground tabular-nums">
                        {t("sidePanels.beadCount", { count: item.count })}
                      </span>
                    </button>
                    <Menu>
                      <MenuTrigger
                        aria-label={t("workspace.moreActions")}
                        className={cn(
                          "inline-flex size-5.5 cursor-pointer items-center justify-center rounded text-subtle-foreground transition-colors hover:bg-fill hover:text-foreground",
                          isActive ? "opacity-100" : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                        )}
                      >
                        <EllipsisIcon className="size-3.5" />
                      </MenuTrigger>
                      <MenuPopup align="end" side="bottom">
                        <MenuItem
                          disabled={item.code === activeColor}
                          onClick={() => onReplaceColor(item.code, item.count)}
                        >
                          <ArrowLeftRightIcon />
                          <span>
                            {t("sidePanels.legendReplace", {
                              fromCode: item.code,
                              activeColor
                            })}
                          </span>
                        </MenuItem>
                        <MenuItem
                          variant="destructive"
                          onClick={() => onDeleteColor(item.code, item.count)}
                        >
                          <Trash2Icon />
                          <span>{t("sidePanels.legendDelete", { fromCode: item.code })}</span>
                        </MenuItem>
                      </MenuPopup>
                    </Menu>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </section>

      <section
        aria-label={t("defaultPalette.sectionLabel")}
        className="flex min-h-0 flex-1 flex-col overflow-hidden"
      >
        <div className="flex h-8 shrink-0 items-center justify-between px-3 pt-1">
          <h2 className="text-[11px] font-semibold leading-4 text-foreground">
            {t("sidePanels.allColors")}
          </h2>
          <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
            {defaultPalette.length}
          </span>
        </div>

        <div className="shrink-0 px-3 pb-2">
          <SearchInput
            ariaLabel={t("sidePanels.searchLabel")}
            placeholder={t("sidePanels.searchPlaceholder")}
            value={query}
            onValueChange={setQuery}
          />
        </div>

        <ScrollArea>
          <div className="px-3 pb-3">
            {isSearching ? (
              filteredColors.length === 0 ? (
                <p className="py-4 text-center text-[11px] text-muted-foreground">
                  {t("sidePanels.noMatchingColors")}
                </p>
              ) : (
                <div className="grid grid-cols-8 gap-1">
                  {filteredColors.map((color) => {
                    const isActive = activeColor === color.code;
                    return (
                      <button
                        aria-label={t("defaultPalette.selectColor", { code: color.code })}
                        aria-pressed={isActive}
                        className={cn(
                          "aspect-square cursor-pointer rounded ring-1 ring-inset ring-black/12 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isActive && "z-10 ring-2 ring-foreground ring-offset-1 ring-offset-surface"
                        )}
                        key={color.code}
                        style={{ backgroundColor: color.hex }}
                        title={color.code}
                        type="button"
                        onClick={() => onSelectColor(color.code)}
                      />
                    );
                  })}
                </div>
              )
            ) : (
              <div className="flex flex-col gap-2">
                {hueGroups.map((group) => (
                  <div key={group.id}>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-muted-foreground">
                      <span>{t(`sidePanels.hueBands.${group.id}`)}</span>
                      <span className="font-mono tabular-nums">{group.colors.length}</span>
                    </div>
                    <div className="grid grid-cols-9 gap-[3px]">
                      {group.colors.map((color) => {
                        const isActive = activeColor === color.code;
                        return (
                          <button
                            aria-label={t("defaultPalette.selectColor", { code: color.code })}
                            aria-pressed={isActive}
                            className={cn(
                              "aspect-square cursor-pointer rounded ring-1 ring-inset ring-black/12 transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                              isActive && "z-10 ring-2 ring-foreground ring-offset-1 ring-offset-surface"
                            )}
                            key={color.code}
                            style={{ backgroundColor: color.hex }}
                            title={color.code}
                            type="button"
                            onClick={() => onSelectColor(color.code)}
                          />
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </ScrollArea>
      </section>
    </div>
  );
}

type QuickPaletteContentProps = {
  activeColor: string;
  legend: PatternLegendItem[];
  recentColors: string[];
  paletteByCode: Map<string, { hex: string }>;
  onSelectColor: (code: string) => void;
  onOpenFullPalette?: () => void;
};

export function QuickPaletteContent({
  activeColor,
  legend,
  recentColors,
  paletteByCode,
  onSelectColor,
  onOpenFullPalette
}: QuickPaletteContentProps): ReactElement {
  const { t } = useTranslation();
  const topUsed = useMemo(
    () => [...legend].sort((left, right) => right.count - left.count).slice(0, 10),
    [legend]
  );

  return (
    <div className="flex w-60 flex-col gap-2.5">
      {topUsed.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold text-foreground">
            {t("sidePanels.usedInChart")}
          </span>
          <div className="flex flex-wrap gap-1">
            {topUsed.map((item) => {
              const hex = paletteByCode.get(item.code)?.hex ?? "#ffffff";
              const isActive = activeColor === item.code;
              return (
                <button
                  aria-label={t("defaultPalette.selectColor", { code: item.code })}
                  aria-pressed={isActive}
                  className={cn(
                    "flex w-10 cursor-pointer flex-col items-center gap-0.5 rounded-md py-1 font-mono text-[11px] transition-colors",
                    isActive
                      ? "bg-muted font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                  key={item.code}
                  type="button"
                  onClick={() => onSelectColor(item.code)}
                >
                  <BeadSwatch hex={hex} size="md" />
                  <span>{item.code}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {recentColors.length > 0 ? (
        <div className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold text-foreground">
            {t("workspace.recentColors")}
          </span>
          <div className="flex flex-wrap gap-1">
            {recentColors.map((code) => {
              const hex = paletteByCode.get(code)?.hex;
              if (hex === undefined) {
                return null;
              }
              const isActive = activeColor === code;
              return (
                <button
                  aria-label={t("defaultPalette.selectColor", { code })}
                  aria-pressed={isActive}
                  className={cn(
                    "flex w-10 cursor-pointer flex-col items-center gap-0.5 rounded-md py-1 font-mono text-[11px] transition-colors",
                    isActive
                      ? "bg-muted font-medium text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground"
                  )}
                  key={code}
                  type="button"
                  onClick={() => onSelectColor(code)}
                >
                  <BeadSwatch hex={hex} size="md" />
                  <span>{code}</span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      {onOpenFullPalette !== undefined ? (
        <Button className="w-full justify-between" size="sm" variant="secondary" onClick={onOpenFullPalette}>
          <span>{t("workspace.openAllColors")}</span>
          <kbd className="font-mono text-[10px] text-subtle-foreground">[</kbd>
        </Button>
      ) : null}
    </div>
  );
}
