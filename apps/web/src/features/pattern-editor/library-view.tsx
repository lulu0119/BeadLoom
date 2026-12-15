"use client";

import { useEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  ArrowLeftIcon,
  CopyIcon,
  EllipsisIcon,
  FileDownIcon,
  ImageDownIcon,
  PencilLineIcon,
  PlusIcon,
  SettingsIcon,
  Trash2Icon,
  UploadIcon
} from "lucide-react";
import Image from "next/image";
import { useTranslation } from "react-i18next";
import { buildLegend, type PatternDocument } from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import {
  Button,
  cn,
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  Input,
  Menu,
  MenuItem,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
  PageHeader,
  PageShell,
  SearchInput,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  Separator
} from "@beadloom/ui";
import { publicPath } from "../../../base-path";
import type { PatternRecord } from "@/lib/pattern-storage";

export type PatternLibrarySort = "updatedDesc" | "createdDesc" | "titleAsc";

export type LibraryViewProps = {
  patterns: PatternRecord[];
  activeRecord: PatternRecord | null;
  onReturnToEditor: () => void;
  onOpenPattern: (patternId: string) => void;
  onRenamePattern: (patternId: string, title: string) => void;
  onDuplicatePattern: (patternId: string) => void;
  onDeletePattern: (patternId: string) => void;
  onExportPng: (record: PatternRecord) => void;
  onExportJson: (record: PatternRecord) => void;
  onImportJsonFile: (file: File) => void;
  onNewChart: () => void;
  onOpenSettings: () => void;
};

function PatternCardThumbnail({ pattern }: { pattern: PatternDocument }): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const paletteByCode = useMemo(
    () => new Map(defaultPalette.map((color) => [color.code, color])),
    []
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return;
    }
    canvas.width = pattern.width;
    canvas.height = pattern.height;
    const context = canvas.getContext("2d");
    if (context === null) {
      return;
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, pattern.width, pattern.height);
    for (let row = 0; row < pattern.height; row += 1) {
      for (let column = 0; column < pattern.width; column += 1) {
        const code = pattern.cells[row * pattern.width + column];
        if (code === null) {
          continue;
        }
        const bead = paletteByCode.get(code);
        if (bead === undefined) {
          continue;
        }
        context.fillStyle = bead.hex;
        context.fillRect(column, row, 1, 1);
      }
    }
  }, [paletteByCode, pattern]);

  return (
    <canvas
      className="max-h-28 max-w-28 bg-surface shadow-canvas"
      ref={canvasRef}
      style={{
        imageRendering: "pixelated",
        aspectRatio: `${pattern.width} / ${pattern.height}`,
        width: pattern.width >= pattern.height ? "112px" : "auto",
        height: pattern.height > pattern.width ? "112px" : "auto"
      }}
    />
  );
}

export function LibraryView({
  patterns,
  activeRecord,
  onReturnToEditor,
  onOpenPattern,
  onRenamePattern,
  onDuplicatePattern,
  onDeletePattern,
  onExportPng,
  onExportJson,
  onImportJsonFile,
  onNewChart,
  onOpenSettings
}: LibraryViewProps): ReactElement {
  const { t, i18n } = useTranslation();
  const importInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<PatternLibrarySort>("updatedDesc");
  const [renamingRecord, setRenamingRecord] = useState<PatternRecord | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const [nowMs] = useState(() => Date.now());

  const filteredSorted = useMemo(() => {
    const needle = search.trim().toLowerCase();
    const list =
      needle.length === 0
        ? [...patterns]
        : patterns.filter((record) => record.title.toLowerCase().includes(needle));
    return list.sort((left, right) => {
      if (sort === "titleAsc") {
        return left.title.localeCompare(right.title, undefined, { sensitivity: "base" });
      }
      if (sort === "createdDesc") {
        return right.createdAt.localeCompare(left.createdAt);
      }
      return right.updatedAt.localeCompare(left.updatedAt);
    });
  }, [patterns, search, sort]);

  function formatRelativeTime(iso: string): string {
    const timestamp = Date.parse(iso);
    if (!Number.isFinite(timestamp)) {
      return "";
    }
    const diffMinutes = Math.max(0, Math.floor((nowMs - timestamp) / 60000));
    if (diffMinutes < 1) {
      return t("library.justNow");
    }
    if (diffMinutes < 60) {
      return t("library.minutesAgo", { count: diffMinutes });
    }
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) {
      return t("library.hoursAgo", { count: diffHours });
    }
    return new Date(timestamp).toLocaleDateString(i18n.language, {
      month: "short",
      day: "numeric"
    });
  }

  function startRename(record: PatternRecord): void {
    setRenamingRecord(record);
    setRenameDraft(record.title);
  }

  function submitRename(): void {
    if (renamingRecord === null) {
      return;
    }
    const trimmed = renameDraft.trim();
    if (trimmed.length > 0) {
      onRenamePattern(renamingRecord.id, trimmed);
    }
    setRenamingRecord(null);
  }

  const sortLabel =
    sort === "createdDesc"
      ? t("library.sortCreated")
      : sort === "titleAsc"
        ? t("library.sortTitle")
        : t("library.sortUpdated");

  return (
    <PageShell>
      <PageHeader
        left={
          <>
            <Image
              alt={t("header.logoAlt")}
              className="rounded"
              height={22}
              src={publicPath("/android-chrome-192x192.png")}
              width={22}
            />
            {activeRecord !== null ? (
              <>
                <Separator orientation="vertical" />
                <Button size="sm" variant="ghost" onClick={onReturnToEditor}>
                  <ArrowLeftIcon />
                  <span>{t("library.backToChart", { title: activeRecord.title })}</span>
                </Button>
              </>
            ) : null}
          </>
        }
        right={
          <Button
            aria-label={t("settings.open")}
            size="icon"
            variant="ghost"
            onClick={onOpenSettings}
          >
            <SettingsIcon />
          </Button>
        }
      />

      <input
        accept="application/json,.json"
        className="hidden"
        ref={importInputRef}
        type="file"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file !== undefined) {
            onImportJsonFile(file);
          }
          event.currentTarget.value = "";
        }}
      />

      <main className="min-h-0 flex-1 overflow-y-auto px-6 py-6 md:px-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {t("library.dialogTitle")}
            </h1>
            <span className="text-xs text-subtle-foreground tabular-nums">
              {t("library.count", { count: patterns.length })}
            </span>
            <div className="flex-1" />
            <SearchInput
              ariaLabel={t("library.searchLabel")}
              className="h-8 w-52 border border-border bg-surface hover:bg-surface"
              placeholder={t("library.searchPlaceholder")}
              value={search}
              onValueChange={setSearch}
            />
            <div className="w-36">
              <Select
                value={sort}
                onValueChange={(value) => {
                  if (value !== null) {
                    setSort(value as PatternLibrarySort);
                  }
                }}
              >
                <SelectTrigger
                  aria-label={t("library.sortLabel")}
                  className="border border-border bg-surface hover:bg-muted"
                >
                  <SelectValue>{sortLabel}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="updatedDesc">{t("library.sortUpdated")}</SelectItem>
                  <SelectItem value="createdDesc">{t("library.sortCreated")}</SelectItem>
                  <SelectItem value="titleAsc">{t("library.sortTitle")}</SelectItem>
                </SelectPopup>
              </Select>
            </div>
            <Button size="md" variant="secondary" onClick={() => importInputRef.current?.click()}>
              <UploadIcon />
              <span>{t("library.importJson")}</span>
            </Button>
            <Button size="md" variant="primary" onClick={onNewChart}>
              <PlusIcon />
              <span>{t("library.newChart")}</span>
            </Button>
          </div>

          {filteredSorted.length === 0 ? (
            <p className="py-12 text-center text-xs text-muted-foreground">
              {t("library.emptyFiltered")}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {filteredSorted.map((record) => {
                const legend = record.pattern.legend ?? buildLegend(record.pattern.cells);
                const isCurrent = record.id === activeRecord?.id;
                const colorLabel =
                  legend.length === 0
                    ? t("library.blankLabel")
                    : t("library.colorCount", { count: legend.length });

                return (
                  <article
                    className={cn(
                      "group flex flex-col overflow-hidden rounded-xl border bg-surface transition-[border-color,box-shadow]",
                      isCurrent
                        ? "border-border-strong"
                        : "border-border hover:border-border-strong hover:shadow-xs"
                    )}
                    key={record.id}
                  >
                    <button
                      aria-label={`${t("library.open")} ${record.title}`}
                      className="flex h-40 cursor-pointer items-center justify-center border-b border-border bg-background transition-colors group-hover:bg-neutral-100/80"
                      type="button"
                      onClick={() => onOpenPattern(record.id)}
                    >
                      <PatternCardThumbnail pattern={record.pattern} />
                    </button>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 px-3 py-2.5">
                      <button
                        className="min-w-0 cursor-pointer text-left"
                        type="button"
                        onClick={() => onOpenPattern(record.id)}
                      >
                        <div className="truncate text-xs font-medium text-foreground">
                          {record.title}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-muted-foreground tabular-nums">
                          {record.pattern.width} × {record.pattern.height} · {colorLabel} ·{" "}
                          {formatRelativeTime(record.updatedAt)}
                        </div>
                      </button>

                      <Menu>
                        <MenuTrigger
                          aria-label={t("workspace.moreActions")}
                          render={<Button size="icon" variant="ghost" />}
                        >
                          <EllipsisIcon />
                        </MenuTrigger>
                        <MenuPopup align="end" side="bottom">
                          <MenuItem onClick={() => startRename(record)}>
                            <PencilLineIcon />
                            <span>{t("library.rename")}</span>
                          </MenuItem>
                          <MenuItem onClick={() => onDuplicatePattern(record.id)}>
                            <CopyIcon />
                            <span>{t("library.duplicate")}</span>
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem onClick={() => onExportPng(record)}>
                            <ImageDownIcon />
                            <span>{t("library.exportPng")}</span>
                            <span className="ml-auto pl-3 font-mono text-[10px] text-subtle-foreground">
                              PNG
                            </span>
                          </MenuItem>
                          <MenuItem onClick={() => onExportJson(record)}>
                            <FileDownIcon />
                            <span>{t("library.exportJson")}</span>
                            <span className="ml-auto pl-3 font-mono text-[10px] text-subtle-foreground">
                              JSON
                            </span>
                          </MenuItem>
                          <MenuSeparator />
                          <MenuItem variant="destructive" onClick={() => onDeletePattern(record.id)}>
                            <Trash2Icon />
                            <span>{t("library.delete")}</span>
                          </MenuItem>
                        </MenuPopup>
                      </Menu>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <Dialog
        open={renamingRecord !== null}
        onOpenChange={(open) => {
          if (!open) {
            setRenamingRecord(null);
          }
        }}
      >
        <DialogPopup closeLabel={t("dialog.close")}>
          <DialogHeader>
            <DialogTitle>{t("library.renameTitle")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submitRename();
            }}
          >
            <DialogPanel>
              <Input
                aria-label={t("library.renameTitle")}
                autoFocus
                value={renameDraft}
                onChange={(event) => setRenameDraft(event.currentTarget.value)}
              />
            </DialogPanel>
            <DialogFooter>
              <Button size="sm" variant="ghost" onClick={() => setRenamingRecord(null)}>
                {t("dialog.cancel")}
              </Button>
              <Button size="sm" type="submit" variant="primary">
                {t("dialog.confirm")}
              </Button>
            </DialogFooter>
          </form>
        </DialogPopup>
      </Dialog>
    </PageShell>
  );
}
