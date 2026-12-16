import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import i18n, { i18nInitialization } from "@/i18n/config";
import { resetAppStore, useAppStore } from "./app-store";
import { ChartChatPanel } from "./chart-chat-panel";
import type { ChatLine } from "./chart-chat-transcript";

function renderPanel(): void {
  render(
    <I18nextProvider i18n={i18n}>
      <ChartChatPanel />
    </I18nextProvider>
  );
}

const userLine: ChatLine = { kind: "user", id: "user-1", text: "draw" };

function toolLine(status: "running" | "done"): ChatLine {
  return {
    kind: "tool",
    id: "tool-1",
    toolCallId: "call-1",
    name: "look_at_board",
    status,
    argsText: "{}",
    resultText: status === "done" ? "{}" : null,
    previewUrl: null
  };
}

describe("chart chat thinking indicator", () => {
  beforeAll(async () => {
    await i18nInitialization;
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    resetAppStore();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows thinking while waiting for the first response", () => {
    useAppStore.setState({ chatLines: [userLine], chatBusy: true });
    renderPanel();

    expect(screen.getByText("Thinking")).toBeInTheDocument();
  });

  it("shows thinking after a tool finishes while the turn continues", () => {
    useAppStore.setState({ chatLines: [userLine, toolLine("done")], chatBusy: true });
    renderPanel();

    expect(screen.getByText("Thinking")).toBeInTheDocument();
  });

  it("hides thinking while assistant text streams", () => {
    useAppStore.setState({
      chatLines: [userLine, { kind: "assistantText", id: "text-1", text: "looking" }],
      chatBusy: true
    });
    renderPanel();

    expect(screen.queryByText("Thinking")).not.toBeInTheDocument();
  });

  it("hides thinking while a tool runs", () => {
    useAppStore.setState({ chatLines: [userLine, toolLine("running")], chatBusy: true });
    renderPanel();

    expect(screen.queryByText("Thinking")).not.toBeInTheDocument();
  });

  it("hides thinking when idle", () => {
    useAppStore.setState({ chatLines: [userLine], chatBusy: false });
    renderPanel();

    expect(screen.queryByText("Thinking")).not.toBeInTheDocument();
  });
});

describe("chart chat composer", () => {
  beforeAll(async () => {
    await i18nInitialization;
    await i18n.changeLanguage("en");
  });

  beforeEach(() => {
    resetAppStore();
  });

  afterEach(() => {
    cleanup();
  });

  it("clears the draft immediately on Enter while the turn is still running and keeps later drafts intact", async () => {
    const user = userEvent.setup();
    let resolveTurn!: (sent: boolean) => void;
    const sendChatMessage = vi.fn(
      (_text: string, options?: { onAccepted?: () => void }) => {
        options?.onAccepted?.();
        useAppStore.setState({ chatBusy: true });
        return new Promise<boolean>((resolve) => {
          resolveTurn = resolve;
        });
      }
    );
    useAppStore.setState({
      llm: { ...useAppStore.getState().llm, apiKey: "sk-test" },
      sendChatMessage
    });

    renderPanel();
    const composer = screen.getByPlaceholderText(/describe an edit/i);
    expect(composer).not.toHaveClass("shadow-xs/5");

    await user.type(composer, "fix the mouth{Enter}");
    expect(sendChatMessage).toHaveBeenCalledTimes(1);
    expect(composer).toHaveValue("");

    await user.type(composer, "next instruction");
    resolveTurn(true);
    await Promise.resolve();
    expect(composer).toHaveValue("next instruction");
  });

  it("does not submit a queued draft when clicking Stop", async () => {
    const user = userEvent.setup();
    const sendChatMessage = vi.fn(async () => true);
    const interruptChat = vi.fn(() => {
      useAppStore.setState({ chatBusy: false });
    });
    useAppStore.setState({
      chatBusy: true,
      llm: { ...useAppStore.getState().llm, apiKey: "sk-test" },
      sendChatMessage,
      interruptChat
    });

    renderPanel();
    const composer = screen.getByPlaceholderText(/describe an edit/i);
    await user.type(composer, "draft while busy");
    await user.click(screen.getByRole("button", { name: /^stop$/i }));

    expect(interruptChat).toHaveBeenCalledTimes(1);
    expect(sendChatMessage).not.toHaveBeenCalled();
    expect(composer).toHaveValue("draft while busy");
  });
});
