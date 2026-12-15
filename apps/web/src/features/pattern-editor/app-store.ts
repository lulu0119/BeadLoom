import { create } from "zustand";
import { subscribeWithSelector } from "zustand/middleware";
import type { PatternPoint } from "@beadloom/core";
import {
  loadPatternLibraryFromLocalStorage,
  savePatternLibraryToLocalStorage
} from "@/lib/pattern-storage";
import { clearPendingPrompt } from "./agent-debug-log";
import { createChatSlice, initialChatState, type ChatSlice } from "./chat-slice";
import {
  createLibrarySlice,
  emptyLibrary,
  initialLibraryState,
  type LibrarySlice
} from "./library-slice";
import {
  defaultLlmSettings,
  loadLlmSettings,
  saveLlmSettings,
  type LlmSettings
} from "./llm-settings";
import type { BeadCodeMode, EditorTool } from "./pattern-editor-utils";

export type AppView = "editor" | "start" | "photo" | "library";
export type ZoomMode = "fit" | "manual";

const WORKSPACE_STORAGE_KEY = "beadloom.workspace";
const MAX_RECENT_COLORS = 6;

type PersistedWorkspace = {
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
};

function loadWorkspacePrefs(): PersistedWorkspace {
  if (typeof window === "undefined") {
    return { leftPanelOpen: true, rightPanelOpen: true };
  }
  try {
    const raw = window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
    if (raw === null) {
      return { leftPanelOpen: true, rightPanelOpen: true };
    }
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace>;
    return {
      leftPanelOpen: typeof parsed.leftPanelOpen === "boolean" ? parsed.leftPanelOpen : true,
      rightPanelOpen: typeof parsed.rightPanelOpen === "boolean" ? parsed.rightPanelOpen : true
    };
  } catch {
    return { leftPanelOpen: true, rightPanelOpen: true };
  }
}

function saveWorkspacePrefs(prefs: PersistedWorkspace): void {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    return;
  }
}

export type AppStoreState = LibrarySlice &
  ChatSlice & {
    activeView: AppView;
    photoInitialFile: File | null;
    zoom: number;
    zoomMode: ZoomMode;
    beadCodeMode: BeadCodeMode;
    activeTool: EditorTool;
    activeColor: string;
    recentColors: string[];
    lineStartPoint: PatternPoint | null;
    linePreviewPoint: PatternPoint | null;
    leftPanelOpen: boolean;
    rightPanelOpen: boolean;
    mobileSheet: "none" | "palette" | "agent";
    llm: LlmSettings;
    settingsOpen: boolean;
    resizeOpen: boolean;
    hydrated: boolean;
    setActiveView: (view: AppView) => void;
    openPhotoImport: (initialFile?: File | null) => void;
    setZoom: (zoom: number, mode?: ZoomMode) => void;
    setZoomMode: (mode: ZoomMode) => void;
    setBeadCodeMode: (mode: BeadCodeMode) => void;
    setActiveTool: (tool: EditorTool) => void;
    setActiveColor: (color: string) => void;
    setLineStartPoint: (point: PatternPoint | null) => void;
    setLinePreviewPoint: (point: PatternPoint | null) => void;
    toggleLeftPanel: () => void;
    toggleRightPanel: () => void;
    setMobileSheet: (sheet: "none" | "palette" | "agent") => void;
    updateLlmField: (patch: Partial<LlmSettings>) => void;
    setSettingsOpen: (open: boolean) => void;
    setResizeOpen: (open: boolean) => void;
    hydrateApp: () => void;
  };

function initialChromeState(): Pick<
  AppStoreState,
  | "activeView"
  | "photoInitialFile"
  | "zoom"
  | "zoomMode"
  | "beadCodeMode"
  | "activeTool"
  | "activeColor"
  | "recentColors"
  | "lineStartPoint"
  | "linePreviewPoint"
  | "leftPanelOpen"
  | "rightPanelOpen"
  | "mobileSheet"
  | "llm"
  | "settingsOpen"
  | "resizeOpen"
  | "hydrated"
> {
  return {
    activeView: "start",
    photoInitialFile: null,
    zoom: 1,
    zoomMode: "fit",
    beadCodeMode: "auto",
    activeTool: "pencil",
    activeColor: "F4",
    recentColors: ["F4", "H7", "A25", "B8"],
    lineStartPoint: null,
    linePreviewPoint: null,
    leftPanelOpen: true,
    rightPanelOpen: true,
    mobileSheet: "none",
    llm: { ...defaultLlmSettings },
    settingsOpen: false,
    resizeOpen: false,
    hydrated: false
  };
}

export const useAppStore = create<AppStoreState>()(
  subscribeWithSelector((set, get, api) => ({
    ...createLibrarySlice(set, get, api),
    ...createChatSlice(set, get, api),
    ...initialChromeState(),
    setActiveView: (activeView) => {
      set({ activeView, ...(activeView !== "photo" ? { photoInitialFile: null } : {}) });
    },
    openPhotoImport: (initialFile = null) => {
      set({ activeView: "photo", photoInitialFile: initialFile });
    },
    setZoom: (zoom, mode = "manual") => {
      set({ zoom, zoomMode: mode });
    },
    setZoomMode: (zoomMode) => {
      set({ zoomMode });
    },
    setBeadCodeMode: (beadCodeMode) => {
      set({ beadCodeMode });
    },
    setActiveTool: (activeTool) => {
      set({ activeTool });
    },
    setActiveColor: (color) => {
      set((state) => {
        const nextRecent = [color, ...state.recentColors.filter((code) => code !== color)].slice(
          0,
          MAX_RECENT_COLORS
        );
        return { activeColor: color, recentColors: nextRecent };
      });
    },
    setLineStartPoint: (lineStartPoint) => {
      set({ lineStartPoint });
    },
    setLinePreviewPoint: (linePreviewPoint) => {
      set({ linePreviewPoint });
    },
    toggleLeftPanel: () => {
      const next = !get().leftPanelOpen;
      saveWorkspacePrefs({ leftPanelOpen: next, rightPanelOpen: get().rightPanelOpen });
      set({ leftPanelOpen: next });
    },
    toggleRightPanel: () => {
      const next = !get().rightPanelOpen;
      saveWorkspacePrefs({ leftPanelOpen: get().leftPanelOpen, rightPanelOpen: next });
      set({ rightPanelOpen: next });
    },
    setMobileSheet: (mobileSheet) => {
      set({ mobileSheet });
    },
    updateLlmField: (patch) => {
      const next = { ...get().llm, ...patch };
      saveLlmSettings(next);
      set({ llm: next, agent: null });
    },
    setSettingsOpen: (settingsOpen) => {
      set({ settingsOpen });
    },
    setResizeOpen: (resizeOpen) => {
      set({ resizeOpen });
    },
    hydrateApp: () => {
      const llm = loadLlmSettings();
      const prefs = loadWorkspacePrefs();
      const stored = loadPatternLibraryFromLocalStorage();
      if (stored === null) {
        const library = emptyLibrary();
        savePatternLibraryToLocalStorage(library);
        set({
          hydrated: true,
          llm,
          library,
          leftPanelOpen: prefs.leftPanelOpen,
          rightPanelOpen: prefs.rightPanelOpen,
          activeView: "start"
        });
        return;
      }
      set({
        hydrated: true,
        llm,
        library: stored,
        leftPanelOpen: prefs.leftPanelOpen,
        rightPanelOpen: prefs.rightPanelOpen,
        activeView: stored.patterns.length === 0 ? "start" : "editor"
      });
    }
  }))
);

if (typeof window !== "undefined") {
  useAppStore.subscribe(
    (state) => state.library,
    (library) => {
      try {
        savePatternLibraryToLocalStorage(library);
      } catch {
        return;
      }
    }
  );
}

export function resetAppStore(): void {
  clearPendingPrompt();
  useAppStore.setState({
    ...initialLibraryState(),
    ...initialChatState(),
    ...initialChromeState()
  });
}
