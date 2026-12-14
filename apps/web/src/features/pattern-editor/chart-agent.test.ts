import { createBlankPattern } from "@beadloom/core";
import { defaultPalette } from "@beadloom/palettes";
import { user, type AgentEvent, type AgentInput, type RunnerResult } from "@apeira/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMemoryAgentLogBackend,
  getTurnDetail,
  setAgentLogBackendForTesting,
  type AgentLogBackend
} from "./agent-debug-log";
import { consumeAgentRun, createChartAgent, createChartTools } from "./chart-agent";
import * as lookAtBoardModule from "./look-at-board";

function toolCallStepResult(toolCallId: string, toolName: string, args: unknown): RunnerResult {
  const serializedArgs = JSON.stringify(args);
  return {
    output: [
      {
        role: "assistant",
        type: "message",
        content: "",
        tool_calls: [
          {
            id: toolCallId,
            type: "function",
            function: { name: toolName, arguments: serializedArgs }
          }
        ]
      }
    ],
    toolCalls: [
      {
        args: serializedArgs,
        toolCallId,
        toolCallType: "function",
        toolName
      }
    ]
  };
}

describe("look_at_board preview", () => {
  it("paints the top-left cell after the gutter in 0-based pattern space", () => {
    const pattern = createBlankPattern(2, 2);
    pattern.cells[0] = "H7";
    const paletteByCode = new Map(defaultPalette.map((color) => [color.code, color]));
    const preview = lookAtBoardModule.renderBoardPreview(pattern, paletteByCode);
    const gutter = 16;
    const black = preview.pixels[gutter * preview.width + gutter];
    expect(black).toEqual({ red: 0, green: 0, blue: 0 });
  });
});

describe("chart agent tools", () => {
  let logBackend: AgentLogBackend;

  beforeEach(() => {
    logBackend = createMemoryAgentLogBackend();
    setAgentLogBackendForTesting(logBackend);
  });

  afterEach(() => {
    setAgentLogBackendForTesting(null);
    vi.restoreAllMocks();
  });

  it("mutates the document when createAgent executes set_cells tool calls", async () => {
    let pattern = createBlankPattern(4, 4);
    const seenStepNumbers: number[] = [];
    const seenEvents: AgentEvent[] = [];
    const agent = createChartAgent({
      getPattern: () => pattern,
      commitPattern: (next) => {
        pattern = next;
      },
      llm: { apiKey: "test", baseURL: "https://example.test/v1/", model: "test" },
      runner: async (context) => {
        seenStepNumbers.push(context.stepNumber);
        if (context.stepNumber === 0) {
          return toolCallStepResult("call-1", "set_cells", {
            cells: [{ column: 1, row: 0, code: "H7" }]
          });
        }
        expect(
          context.input.some(
            (entry) => entry.type === "function_call_output" && entry.call_id === "call-1"
          )
        ).toBe(true);
        return { output: [], toolCalls: [] };
      }
    });

    await agent.init();
    await consumeAgentRun(agent, user("paint"), (event) => {
      seenEvents.push(event);
    });

    expect(pattern.cells[1]).toBe("H7");
    expect(seenStepNumbers).toEqual([0, 1]);
    expect(
      seenEvents.some((event) => event.type === "tool-result.done" && event.toolCallId === "call-1")
    ).toBe(true);
    expect(seenEvents.at(-1)?.type).toBe("turn.done");
  });

  it("lists each palette code as used or unused on the current board", async () => {
    const pattern = createBlankPattern(2, 2);
    pattern.cells[0] = "H7";
    const tools = createChartTools({
      getPattern: () => pattern,
      commitPattern: () => undefined
    });
    const listPalette = tools.find((entry) => entry.function.name === "list_palette");
    if (listPalette === undefined) {
      throw new Error("list_palette tool missing");
    }
    const raw = await listPalette.execute(
      {},
      { abortSignal: new AbortController().signal, messages: [], toolCallId: "call-palette" }
    );
    const parsed = JSON.parse(typeof raw === "string" ? raw : String(raw)) as {
      colors: { code: string; hex: string; used: boolean }[];
    };
    const black = parsed.colors.find((color) => color.code === "H7");
    const unused = parsed.colors.find((color) => color.code === "A1");
    expect(parsed.colors).toHaveLength(defaultPalette.length);
    expect(black).toEqual({ code: "H7", hex: "#000000", used: true });
    expect(unused?.used).toBe(false);
    expect(unused?.hex).toMatch(/^#[0-9A-Fa-f]{6}$/);
  });

  it("injects look_at_board preview once on the next step without persisting it", async () => {
    const pattern = createBlankPattern(2, 2);
    const previewUrl = "data:image/png;base64,abc123";
    vi.spyOn(lookAtBoardModule, "previewToDataUrl").mockReturnValue(previewUrl);
    const receivedPreviews: Array<{ previewUrl: string; toolCallId: string }> = [];
    const inputsByStep: Array<readonly AgentInput[]> = [];
    let recordedTurnId = "";

    const agent = createChartAgent({
      getPattern: () => pattern,
      commitPattern: () => undefined,
      llm: { apiKey: "test", baseURL: "https://example.test/v1", model: "test-model" },
      onBoardPreview: (url, toolCallId) => {
        receivedPreviews.push({ previewUrl: url, toolCallId });
      },
      runner: async (context) => {
        recordedTurnId = context.turnId;
        inputsByStep.push(context.input);

        if (context.stepNumber === 0) {
          return toolCallStepResult("call-look", "look_at_board", {});
        }
        if (context.stepNumber === 1) {
          return toolCallStepResult("call-palette", "list_palette", {});
        }
        return { output: [], toolCalls: [] };
      }
    });

    await agent.init();
    await consumeAgentRun(agent, user("inspect"), () => undefined);

    const hasPreview = (inputs: readonly AgentInput[]) =>
      inputs.some(
        (entry) =>
          entry.type === "message" &&
          entry.role === "user" &&
          Array.isArray(entry.content) &&
          entry.content.some((part) => part.type === "input_image" && part.image_url === previewUrl)
      );

    expect(receivedPreviews).toEqual([{ previewUrl, toolCallId: "call-look" }]);
    expect(hasPreview(inputsByStep[0] ?? [])).toBe(false);
    expect(inputsByStep[1]?.at(-1)).toEqual({
      role: "user",
      type: "message",
      content: [
        {
          type: "input_text",
          text: "look_at_board preview. Image ticks are 1-based; tools stay 0-based."
        },
        { type: "input_image", image_url: previewUrl }
      ]
    });
    expect(hasPreview(inputsByStep[2] ?? [])).toBe(false);

    const detail = await getTurnDetail(recordedTurnId);
    expect(detail?.requests.map((request) => request.injectedPreviewCount)).toEqual([0, 1, 0]);
  });

  it("caps agent turns at 20 steps even when tool calls continue", async () => {
    const pattern = createBlankPattern(2, 2);
    let runnerCalls = 0;
    const seenEvents: AgentEvent[] = [];

    const agent = createChartAgent({
      getPattern: () => pattern,
      commitPattern: () => undefined,
      llm: { apiKey: "test", baseURL: "https://example.test/v1/", model: "test" },
      runner: async (context) => {
        runnerCalls += 1;
        return toolCallStepResult(`call-${context.stepNumber}`, "list_palette", {});
      }
    });

    await agent.init();
    await consumeAgentRun(agent, user("loop"), (event) => {
      seenEvents.push(event);
    });

    expect(runnerCalls).toBe(20);
    expect(seenEvents.at(-1)?.type).toBe("turn.done");
  });

  it("rewrites stored developer messages from interrupts to system messages", async () => {
    const pattern = createBlankPattern(2, 2);
    let runCount = 0;
    let secondTurnInput: readonly AgentInput[] = [];

    const agent = createChartAgent({
      getPattern: () => pattern,
      commitPattern: () => undefined,
      llm: { apiKey: "test", baseURL: "https://example.test/v1/", model: "test" },
      runner: async (context) => {
        runCount += 1;
        if (runCount === 1) {
          return await new Promise((_resolve, reject) => {
            context.abortSignal?.addEventListener("abort", () => {
              reject(new DOMException("Aborted", "AbortError"));
            });
            void agent.interrupt("user interrupted");
          });
        }
        secondTurnInput = context.input;
        return { output: [], toolCalls: [] };
      }
    });

    await agent.init();
    const firstTurnEvents: AgentEvent[] = [];
    await consumeAgentRun(agent, user("first"), (event) => {
      firstTurnEvents.push(event);
    });
    expect(firstTurnEvents.at(-1)?.type).toBe("turn.aborted");

    await consumeAgentRun(agent, user("second"), () => undefined);

    expect(
      secondTurnInput.some((entry) => entry.type === "message" && entry.role === "developer")
    ).toBe(false);
    expect(
      secondTurnInput.some(
        (entry) =>
          entry.type === "message" &&
          entry.role === "system" &&
          typeof entry.content === "string" &&
          entry.content.includes("<turn_aborted>")
      )
    ).toBe(true);
  });
});
