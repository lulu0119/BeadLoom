import type { Agent, AgentEvent } from "@apeira/core";
import { createBlankPattern } from "@beadloom/core";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n, { i18nInitialization } from "@/i18n/config";
import {
  PATTERN_LIBRARY_STORAGE_KEY,
  type PatternLibraryDocument
} from "@/lib/pattern-storage";
import { resetAppStore, useAppStore } from "./app-store";
import { consumeAgentRun, createChartAgent } from "./chart-agent";
import { LLM_SETTINGS_STORAGE_KEY } from "./llm-settings";

vi.mock("./chart-agent", () => ({
  createChartAgent: vi.fn(),
  consumeAgentRun: vi.fn()
}));

const mockedCreateChartAgent = vi.mocked(createChartAgent);
const mockedConsumeAgentRun = vi.mocked(consumeAgentRun);

function storedLibrary(patterns: number): PatternLibraryDocument {
  return {
    version: 1,
    activePatternId: patterns > 0 ? "stored-1" : null,
    patterns:
      patterns > 0
        ? [
            {
              id: "stored-1",
              title: "Stored",
              createdAt: "2026-01-01T00:00:00.000Z",
              updatedAt: "2026-01-01T00:00:00.000Z",
              pattern: createBlankPattern(8, 8)
            }
          ]
        : []
  };
}

beforeAll(async () => {
  await i18nInitialization;
  await i18n.changeLanguage("en");
});

beforeEach(() => {
  resetAppStore();
  localStorage.removeItem(PATTERN_LIBRARY_STORAGE_KEY);
  localStorage.removeItem(LLM_SETTINGS_STORAGE_KEY);
  localStorage.removeItem("beadloom.workspace");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("hydrateApp", () => {
  it("seeds and saves an empty library when storage is missing", () => {
    useAppStore.getState().hydrateApp();

    const state = useAppStore.getState();
    expect(state.hydrated).toBe(true);
    expect(state.library.patterns).toHaveLength(0);
    expect(state.activeView).toBe("start");
    const raw = localStorage.getItem(PATTERN_LIBRARY_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(raw!).toContain('"patterns"');
  });

  it("opens the editor directly when stored patterns exist", () => {
    localStorage.setItem(PATTERN_LIBRARY_STORAGE_KEY, JSON.stringify(storedLibrary(1)));
    useAppStore.getState().hydrateApp();

    const state = useAppStore.getState();
    expect(state.library.patterns).toHaveLength(1);
    expect(state.library.activePatternId).toBe("stored-1");
    expect(state.activeView).toBe("editor");
  });

  it("shows start view when the stored library is empty", () => {
    localStorage.setItem(PATTERN_LIBRARY_STORAGE_KEY, JSON.stringify(storedLibrary(0)));
    useAppStore.getState().hydrateApp();

    expect(useAppStore.getState().activeView).toBe("start");
  });

  it("loads stored llm settings and workspace panel state", () => {
    localStorage.setItem(
      LLM_SETTINGS_STORAGE_KEY,
      JSON.stringify({ apiKey: "sk-test", baseURL: "https://example.test/", model: "test-model" })
    );
    localStorage.setItem(
      "beadloom.workspace",
      JSON.stringify({ leftPanelOpen: false, rightPanelOpen: false })
    );
    useAppStore.getState().hydrateApp();

    expect(useAppStore.getState().llm).toMatchObject({ apiKey: "sk-test", model: "test-model" });
    expect(useAppStore.getState().leftPanelOpen).toBe(false);
    expect(useAppStore.getState().rightPanelOpen).toBe(false);
  });
});

describe("library actions", () => {
  beforeEach(() => {
    useAppStore.getState().addChart(createBlankPattern(4, 4));
  });

  it("persists pattern edits to the active record", () => {
    const before = useAppStore.getState().library.patterns[0]!.updatedAt;
    useAppStore.getState().persistPattern(createBlankPattern(6, 6));

    const record = useAppStore.getState().library.patterns[0]!;
    expect(record.pattern.width).toBe(6);
    expect(record.updatedAt >= before).toBe(true);
  });

  it("ignores pattern edits when the library is empty", () => {
    const activeId = useAppStore.getState().library.activePatternId!;
    useAppStore.getState().deletePattern(activeId);
    const library = useAppStore.getState().library;

    useAppStore.getState().persistPattern(createBlankPattern(6, 6));

    expect(useAppStore.getState().library).toBe(library);
  });

  it("updates the active pattern through updater functions", () => {
    useAppStore.getState().updateActivePattern((previous) => ({ ...previous, width: 10 }));

    expect(useAppStore.getState().library.patterns[0]!.pattern.width).toBe(10);
  });

  it("opens another pattern and resets chat", () => {
    useAppStore.getState().addChart(createBlankPattern(2, 2));
    const secondId = useAppStore.getState().library.activePatternId!;
    useAppStore.getState().addChart(createBlankPattern(3, 3));
    useAppStore.setState({ chatLines: [{ kind: "user", id: "u", text: "hi" }], activeView: "library" });

    useAppStore.getState().openPattern(secondId);

    const state = useAppStore.getState();
    expect(state.library.activePatternId).toBe(secondId);
    expect(state.library.patterns).toHaveLength(3);
    expect(state.chatLines).toHaveLength(0);
    expect(state.activeView).toBe("editor");
  });

  it("deletes and restores a pattern via undo", () => {
    const activeId = useAppStore.getState().library.activePatternId!;

    const deleted = useAppStore.getState().deletePattern(activeId);
    expect(deleted?.id).toBe(activeId);
    expect(useAppStore.getState().library.patterns).toHaveLength(0);
    expect(useAppStore.getState().activeView).toBe("start");

    useAppStore.getState().restoreDeletedPattern();
    expect(useAppStore.getState().library.patterns).toHaveLength(1);
    expect(useAppStore.getState().library.patterns[0]!.id).toBe(activeId);
  });

  it("moves activation to the first pattern when deleting the active one", () => {
    useAppStore.getState().addChart(createBlankPattern(2, 2));
    const firstId = useAppStore.getState().library.patterns[0]!.id;
    const secondId = useAppStore.getState().library.patterns[1]!.id;

    useAppStore.getState().deletePattern(secondId);

    const state = useAppStore.getState();
    expect(state.library.activePatternId).toBe(firstId);
    expect(state.activeView).toBe("editor");
  });

  it("duplicates a pattern with a suffixed title", () => {
    const sourceId = useAppStore.getState().library.patterns[0]!.id;

    useAppStore.getState().duplicatePattern(sourceId);

    const state = useAppStore.getState();
    expect(state.library.patterns).toHaveLength(2);
    const copy = state.library.patterns[1]!;
    expect(state.library.activePatternId).toBe(copy.id);
    expect(copy.title).toContain(state.library.patterns[0]!.title);
    expect(copy.pattern).toEqual(state.library.patterns[0]!.pattern);
    expect(copy.pattern).not.toBe(state.library.patterns[0]!.pattern);
  });

  it("renames a pattern and saves to localStorage", () => {
    useAppStore.getState().renamePattern(useAppStore.getState().library.patterns[0]!.id, "Persisted");

    const raw = localStorage.getItem(PATTERN_LIBRARY_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(raw!).toContain("Persisted");
  });
});

describe("settings and workspace actions", () => {
  it("auto-saves llm field changes to localStorage", () => {
    useAppStore.getState().updateLlmField({ apiKey: "sk-saved" });

    expect(useAppStore.getState().llm.apiKey).toBe("sk-saved");
    expect(localStorage.getItem(LLM_SETTINGS_STORAGE_KEY)).toContain("sk-saved");
  });

  it("toggles and persists left and right panel collapse states", () => {
    useAppStore.getState().toggleLeftPanel();
    expect(useAppStore.getState().leftPanelOpen).toBe(false);

    useAppStore.getState().toggleRightPanel();
    expect(useAppStore.getState().rightPanelOpen).toBe(false);

    const raw = localStorage.getItem("beadloom.workspace");
    expect(raw).toContain('"leftPanelOpen":false');
    expect(raw).toContain('"rightPanelOpen":false');
  });

  it("tracks recent colors without duplicates", () => {
    useAppStore.getState().setActiveColor("B12");
    useAppStore.getState().setActiveColor("A25");
    useAppStore.getState().setActiveColor("B12");

    expect(useAppStore.getState().recentColors[0]).toBe("B12");
    expect(useAppStore.getState().recentColors.filter((code) => code === "B12")).toHaveLength(1);
  });
});

describe("chat actions", () => {
  const fakeAgent = { init: async () => {}, interrupt: vi.fn(async () => "done") } as unknown as Agent;
  let scriptedEvents: AgentEvent[] = [];

  beforeEach(() => {
    mockedCreateChartAgent.mockReturnValue(fakeAgent);
    mockedConsumeAgentRun.mockImplementation(async (_agent, _input, onEvent) => {
      for (const event of scriptedEvents) {
        onEvent(event);
      }
    });
    useAppStore.getState().updateLlmField({ apiKey: "sk-test" });
    useAppStore.getState().addChart(createBlankPattern(4, 4));
  });

  it("opens settings and returns false without an api key", async () => {
    useAppStore.getState().updateLlmField({ apiKey: "  " });
    const onAccepted = vi.fn();

    const sent = await useAppStore.getState().sendChatMessage("draw", { onAccepted });

    expect(sent).toBe(false);
    expect(onAccepted).not.toHaveBeenCalled();
    expect(useAppStore.getState().settingsOpen).toBe(true);
    expect(mockedCreateChartAgent).not.toHaveBeenCalled();
    expect(useAppStore.getState().chatLines).toHaveLength(0);
  });

  it("ignores concurrent sends while chatBusy is true and notifies onAccepted synchronously when accepted", async () => {
    scriptedEvents = [{ type: "turn.done", turnId: "t" }];
    useAppStore.setState({ chatBusy: true });
    const blockedAccepted = vi.fn();

    expect(await useAppStore.getState().sendChatMessage("duplicate", { onAccepted: blockedAccepted })).toBe(
      false
    );
    expect(blockedAccepted).not.toHaveBeenCalled();
    expect(useAppStore.getState().chatLines).toHaveLength(0);

    useAppStore.setState({ chatBusy: false });
    let acceptedSynchronously = false;
    const turnPromise = useAppStore.getState().sendChatMessage("first", {
      onAccepted: () => {
        acceptedSynchronously = true;
      }
    });
    expect(acceptedSynchronously).toBe(true);
    expect(useAppStore.getState().chatBusy).toBe(true);
    expect(await turnPromise).toBe(true);
  });

  it("sends text and applies streamed events", async () => {
    scriptedEvents = [
      { type: "text.start", turnId: "t" },
      { type: "text.delta", turnId: "t", delta: "hi" },
      { type: "text.done", turnId: "t", content: "hi" },
      { type: "tool-call.start", turnId: "t", toolCallId: "call-1", toolName: "look_at_board" },
      {
        type: "tool-call.done",
        turnId: "t",
        toolCallId: "call-1",
        toolCallType: "function",
        toolName: "look_at_board",
        args: "{}"
      },
      {
        type: "tool-result.done",
        turnId: "t",
        toolCallId: "call-1",
        toolName: "look_at_board",
        args: {},
        result: "{}"
      },
      { type: "turn.done", turnId: "t" }
    ];

    const sent = await useAppStore.getState().sendChatMessage("draw");

    expect(sent).toBe(true);
    const state = useAppStore.getState();
    expect(state.chatBusy).toBe(false);
    expect(state.chatLines.map((line) => line.kind)).toEqual(["user", "assistantText", "tool"]);
    expect(state.chatLines[0]).toMatchObject({ kind: "user", text: "draw" });
    expect(state.chatLines[1]).toMatchObject({ kind: "assistantText", text: "hi" });
    expect(state.chatLines[2]).toMatchObject({ kind: "tool", status: "done", resultText: "{}" });
  });

  it("tracks agent edits and undoes the turn cleanly", async () => {
    scriptedEvents = [{ type: "turn.done", turnId: "t" }];
    await useAppStore.getState().sendChatMessage("draw");

    const options = mockedCreateChartAgent.mock.calls[0]![0];
    const edited = createBlankPattern(4, 4);
    edited.cells[0] = "F4";
    options.commitPattern(edited);

    expect(useAppStore.getState().lastAgentEdit?.bounds).toEqual({
      minColumn: 0,
      maxColumn: 0,
      minRow: 0,
      maxRow: 0,
      count: 1
    });

    useAppStore.getState().undoLastAgentEdit();
    expect(useAppStore.getState().library.patterns[0]!.pattern.cells[0]).toBeNull();
    expect(useAppStore.getState().lastAgentEdit).toBeNull();
  });

  it("interrupts the running agent", async () => {
    scriptedEvents = [{ type: "turn.done", turnId: "t" }];
    await useAppStore.getState().sendChatMessage("draw");
    useAppStore.setState({ chatBusy: true });

    useAppStore.getState().interruptChat();

    expect(fakeAgent.interrupt).toHaveBeenCalledWith("user interrupted");
    expect(useAppStore.getState().chatBusy).toBe(false);
  });
});

describe("resetAppStore", () => {
  it("restores pristine defaults", () => {
    useAppStore.getState().addChart(createBlankPattern(4, 4));
    useAppStore.setState({ chatBusy: true, zoom: 2, settingsOpen: true });

    resetAppStore();

    const state = useAppStore.getState();
    expect(state.library.patterns).toHaveLength(0);
    expect(state.chatBusy).toBe(false);
    expect(state.zoom).toBe(1);
    expect(state.settingsOpen).toBe(false);
    expect(state.activeView).toBe("start");
    expect(state.hydrated).toBe(false);
  });
});
