"use client";

import { useCallback, useEffect, useMemo, type ReactElement } from "react";
import { createBlankPattern, resizePattern, type PatternDocument } from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import { TooltipProvider } from "@beadloom/ui";
import { useTranslation } from "react-i18next";
import { publicPath } from "../../../base-path";
import { renderPatternExportToPngBlob } from "@/lib/pattern-export-image";
import {
  createPatternRecordId,
  exportPatternRecordToJson,
  importPatternRecordFromExportJson,
  patternDownloadBasename,
  triggerBrowserDownload,
  type PatternRecord
} from "@/lib/pattern-storage";
import type { AppStatusMessage } from "./app-status-message";
import { showAppStatusToast } from "./app-status-toast";
import { useAppStore } from "./app-store";
import { EditorWorkspace } from "./editor-workspace";
import { selectActivePattern, selectActiveRecord } from "./library-slice";
import { LibraryView } from "./library-view";
import { PhotoImportView } from "./photo-import-view";
import { ResizeDialog } from "./resize-dialog";
import { createSampleStrawberryPattern } from "./sample-pattern";
import { SettingsSheet } from "./settings-sheet";
import { StartView } from "./start-view";

export function BeadloomApp(): ReactElement {
  const { t } = useTranslation();
  const library = useAppStore((state) => state.library);
  const activeView = useAppStore((state) => state.activeView);
  const photoInitialFile = useAppStore((state) => state.photoInitialFile);
  const settingsOpen = useAppStore((state) => state.settingsOpen);
  const resizeOpen = useAppStore((state) => state.resizeOpen);
  const hydrated = useAppStore((state) => state.hydrated);

  const setActiveView = useAppStore((state) => state.setActiveView);
  const openPhotoImport = useAppStore((state) => state.openPhotoImport);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);
  const setResizeOpen = useAppStore((state) => state.setResizeOpen);
  const persistPattern = useAppStore((state) => state.persistPattern);
  const addChart = useAppStore((state) => state.addChart);
  const openPattern = useAppStore((state) => state.openPattern);
  const deletePattern = useAppStore((state) => state.deletePattern);
  const restoreDeletedPattern = useAppStore((state) => state.restoreDeletedPattern);
  const duplicatePattern = useAppStore((state) => state.duplicatePattern);
  const renamePattern = useAppStore((state) => state.renamePattern);
  const addImportedRecord = useAppStore((state) => state.addImportedRecord);

  const activeRecord = useAppStore(selectActiveRecord);
  const pattern = useAppStore(selectActivePattern);

  useEffect(() => {
    useAppStore.getState().hydrateApp();
  }, []);

  const paletteMapForExport = useMemo(
    () => new Map(defaultPalette.map((color) => [color.code, color])),
    []
  );

  const onAppStatus = useCallback(
    (message: AppStatusMessage) => {
      showAppStatusToast(t, message);
    },
    [t]
  );

  function handleStartBlank(width: number, height: number): void {
    addChart(createBlankPattern(width, height));
  }

  function handleOpenSample(): void {
    addChart(createSampleStrawberryPattern(), t("welcome.sampleTitle"));
  }

  function handleCreateFromImage(nextPattern: PatternDocument, title: string): void {
    addChart(nextPattern, title);
    onAppStatus({ tone: "muted", key: "status.patternCreatedFromImage" });
  }

  function handleResize(width: number, height: number): void {
    if (pattern === null) {
      return;
    }
    if (width === pattern.width && height === pattern.height) {
      return;
    }
    persistPattern(resizePattern(pattern, width, height));
  }

  async function handleExportPng(record: PatternRecord): Promise<void> {
    try {
      const blob = await renderPatternExportToPngBlob(record.pattern, paletteMapForExport, {
        siteTitle: t("meta.title"),
        siteUrl: "https://beadloom.app",
        siteDescription: t("meta.description"),
        logoSrc: publicPath("/android-chrome-192x192.png")
      });
      triggerBrowserDownload(blob, `${patternDownloadBasename(record.title)}.png`);
    } catch {
      onAppStatus({ tone: "accent", key: "status.exportPngFailed" });
    }
  }

  function handleExportJson(record: PatternRecord): void {
    const json = exportPatternRecordToJson(record);
    triggerBrowserDownload(
      new Blob([json], { type: "application/json" }),
      `${patternDownloadBasename(record.title)}.json`
    );
  }

  function handleExportAllCharts(): void {
    const payload = JSON.stringify(
      {
        format: "beadloom.patternLibraryBackup",
        version: 1,
        exportedAt: new Date().toISOString(),
        library
      },
      null,
      2
    );
    triggerBrowserDownload(
      new Blob([payload], { type: "application/json" }),
      "beadloom-library-backup.json"
    );
    onAppStatus({
      tone: "muted",
      key: "status.allPatternsExported",
      params: { count: library.patterns.length }
    });
  }

  async function handleImportJsonFile(file: File): Promise<void> {
    try {
      const json = await file.text();
      const record = importPatternRecordFromExportJson(json, createPatternRecordId);
      addImportedRecord(record);
      onAppStatus({ tone: "muted", key: "status.patternImported" });
    } catch {
      onAppStatus({ tone: "accent", key: "status.patternImportInvalid" });
    }
  }

  function handleDeletePattern(patternId: string): void {
    const deleted = deletePattern(patternId);
    if (deleted === null) {
      return;
    }
    onAppStatus({
      tone: "muted",
      key: "status.patternDeleted",
      params: { title: deleted.title },
      action: { labelKey: "status.undoAction", onClick: restoreDeletedPattern }
    });
  }

  const effectiveView =
    !hydrated
      ? "loading"
      : activeView === "photo"
        ? "photo"
        : activeView === "library"
          ? "library"
          : activeView === "start" || activeRecord === null
            ? "start"
            : "editor";

  return (
    <TooltipProvider delay={300}>
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
        {effectiveView === "start" ? (
          <StartView
            canReturnToEditor={activeRecord !== null}
            onImportJsonFile={(file) => void handleImportJsonFile(file)}
            onOpenSample={handleOpenSample}
            onOpenSettings={() => setSettingsOpen(true)}
            onReturnToEditor={() => setActiveView("editor")}
            onStartBlank={handleStartBlank}
            onStartPhoto={(file) => openPhotoImport(file ?? null)}
          />
        ) : null}

        {effectiveView === "photo" ? (
          <PhotoImportView
            initialFile={photoInitialFile}
            onBack={() => setActiveView(activeRecord !== null ? "editor" : "start")}
            onCreatePattern={handleCreateFromImage}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        ) : null}

        {effectiveView === "library" ? (
          <LibraryView
            activeRecord={activeRecord}
            patterns={library.patterns}
            onDeletePattern={handleDeletePattern}
            onDuplicatePattern={duplicatePattern}
            onExportJson={handleExportJson}
            onExportPng={(record) => void handleExportPng(record)}
            onImportJsonFile={(file) => void handleImportJsonFile(file)}
            onNewChart={() => setActiveView("start")}
            onOpenPattern={openPattern}
            onOpenSettings={() => setSettingsOpen(true)}
            onRenamePattern={renamePattern}
            onReturnToEditor={() => setActiveView("editor")}
          />
        ) : null}

        {effectiveView === "editor" && activeRecord !== null ? (
          <EditorWorkspace
            record={activeRecord}
            onAppStatus={onAppStatus}
            onExportJson={handleExportJson}
            onExportPng={(record) => void handleExportPng(record)}
            onImportJsonFile={(file) => void handleImportJsonFile(file)}
          />
        ) : null}

        <SettingsSheet
          open={settingsOpen}
          onExportAllCharts={handleExportAllCharts}
          onOpenChange={setSettingsOpen}
        />

        {pattern !== null ? (
          <ResizeDialog
            height={pattern.height}
            open={resizeOpen}
            width={pattern.width}
            onCommitSize={handleResize}
            onOpenChange={setResizeOpen}
          />
        ) : null}
      </div>
    </TooltipProvider>
  );
}
