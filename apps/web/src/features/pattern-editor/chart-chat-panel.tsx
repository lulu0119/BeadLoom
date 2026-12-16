"use client";

import { useEffect, useRef, useState, type DragEvent, type FormEvent, type KeyboardEvent, type ReactElement } from "react";
import {
  ArrowRightIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronRightIcon,
  ImagePlusIcon,
  SquareIcon,
  Undo2Icon,
  XIcon
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, ScrollArea, Spinner, Textarea } from "@beadloom/ui";
import { useAppStore } from "./app-store";
import type { ChatLine, ChatToolStatus } from "./chart-chat-transcript";

function formatJsonPayload(raw: string): string {
  if (raw.trim() === "") {
    return raw;
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export function ChartChatPanel(): ReactElement {
  const { t } = useTranslation();
  const lines = useAppStore((state) => state.chatLines);
  const busy = useAppStore((state) => state.chatBusy);
  const hasApiKey = useAppStore((state) => state.llm.apiKey.trim() !== "");
  const attachedName = useAppStore((state) => state.attachedFile?.name ?? null);
  const lastAgentEdit = useAppStore((state) => state.lastAgentEdit);
  const attachFile = useAppStore((state) => state.attachFile);
  const clearAttachedFile = useAppStore((state) => state.clearAttachedFile);
  const sendChatMessage = useAppStore((state) => state.sendChatMessage);
  const interruptChat = useAppStore((state) => state.interruptChat);
  const undoLastAgentEdit = useAppStore((state) => state.undoLastAgentEdit);
  const setSettingsOpen = useAppStore((state) => state.setSettingsOpen);

  const [draft, setDraft] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const bottomAnchorRef = useRef<HTMLDivElement>(null);
  const promptExamples = [
    t("chat.promptExample1"),
    t("chat.promptExample2"),
    t("chat.promptExample3")
  ];

  const visibleLines = lines.filter((line) => line.kind !== "assistantText" || line.text !== "");
  const lastLine = visibleLines.at(-1);
  const showThinking =
    busy &&
    (lastLine === undefined ||
      (lastLine.kind !== "assistantText" &&
        lastLine.kind !== "error" &&
        !(lastLine.kind === "tool" && lastLine.status === "running")));
  const hasMessages = visibleLines.length > 0 || showThinking;

  useEffect(() => {
    const anchor = bottomAnchorRef.current;
    if (anchor !== null && typeof anchor.scrollIntoView === "function") {
      anchor.scrollIntoView({ block: "end" });
    }
  }, [visibleLines.length, showThinking]);

  function toolLabel(name: string): string {
    const key = `chat.toolNames.${name}`;
    const translated = t(key);
    return translated === key ? name : translated;
  }

  function toolStatusText(status: ChatToolStatus): string {
    switch (status) {
      case "running":
        return t("chat.toolRunning");
      case "done":
        return t("chat.toolDone");
      case "error":
        return t("chat.toolError");
    }
  }

  async function submitText(text: string): Promise<void> {
    if (text.trim() === "" && attachedName === null) {
      return;
    }
    const sent = await sendChatMessage(text);
    if (sent) {
      setDraft("");
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    void submitText(draft);
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>): void {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void submitText(draft);
    }
  }

  function handleDrop(event: DragEvent<HTMLElement>): void {
    event.preventDefault();
    const dropped = event.dataTransfer.files[0];
    if (dropped !== undefined && dropped.type.startsWith("image/")) {
      attachFile(dropped);
    }
  }

  function renderLine(line: ChatLine): ReactElement {
    if (line.kind === "user") {
      return (
        <div className="flex justify-end" key={line.id}>
          <div className="max-w-[88%] rounded-[10px] rounded-br-[3px] bg-muted px-2.5 py-2 text-xs leading-4.5 whitespace-pre-wrap text-foreground">
            {line.text}
          </div>
        </div>
      );
    }
    if (line.kind === "assistantText") {
      return (
        <div className="text-xs leading-4.5 whitespace-pre-wrap text-foreground" key={line.id}>
          {line.text}
        </div>
      );
    }
    if (line.kind === "error") {
      return (
        <div
          className="rounded-md bg-destructive-soft px-2.5 py-2 text-xs leading-4.5 whitespace-pre-wrap text-destructive"
          key={line.id}
          role="alert"
        >
          {line.text}
        </div>
      );
    }

    const hasDetails = line.argsText !== "" || line.resultText !== null || line.previewUrl !== null;
    const icon =
      line.status === "running" ? (
        <Spinner className="size-3 text-warning" />
      ) : line.status === "done" ? (
        <CheckIcon className="size-3 text-success" />
      ) : (
        <XIcon className="size-3 text-destructive" />
      );

    return (
      <div className="rounded-md bg-muted px-2 py-1.5 text-[11px] text-muted-foreground" key={line.id}>
        {hasDetails ? (
          <details className="group/tool min-w-0">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">
              {icon}
              <span className="font-medium text-foreground">{toolLabel(line.name)}</span>
              <span className="ml-auto text-[10px] text-subtle-foreground">
                {toolStatusText(line.status)}
              </span>
              <ChevronRightIcon className="size-3 shrink-0 transition-transform group-open/tool:rotate-90" />
            </summary>
            <div className="mt-2 grid min-w-0 gap-2 border-t border-border pt-2">
              {line.argsText !== "" ? (
                <div className="grid min-w-0 gap-1">
                  <span className="text-[10px] text-subtle-foreground">{t("chat.toolArguments")}</span>
                  <pre className="overflow-x-auto font-mono text-[10px] whitespace-pre-wrap text-foreground">
                    {formatJsonPayload(line.argsText)}
                  </pre>
                </div>
              ) : null}
              {line.resultText !== null ? (
                <div className="grid min-w-0 gap-1">
                  <span className="text-[10px] text-subtle-foreground">{t("chat.toolResult")}</span>
                  <pre className="overflow-x-auto font-mono text-[10px] whitespace-pre-wrap text-foreground">
                    {line.resultText}
                  </pre>
                </div>
              ) : null}
              {line.previewUrl !== null ? (
                <div className="grid min-w-0 gap-1">
                  <span className="text-[10px] text-subtle-foreground">{t("chat.toolPreview")}</span>
                  <a href={line.previewUrl} rel="noreferrer" target="_blank">
                    <img
                      alt={t("chat.toolPreviewAlt")}
                      className="h-auto w-full max-w-56 rounded border border-border"
                      src={line.previewUrl}
                    />
                  </a>
                </div>
              ) : null}
            </div>
          </details>
        ) : (
          <div className="flex items-center gap-1.5">
            {icon}
            <span className="font-medium text-foreground">{toolLabel(line.name)}</span>
            <span className="ml-auto text-[10px] text-subtle-foreground">
              {toolStatusText(line.status)}
            </span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
      data-testid="chart-chat-panel"
      onDragOver={(event) => event.preventDefault()}
      onDrop={handleDrop}
    >
      <ScrollArea>
        <div aria-busy={busy} className="flex flex-col gap-3 p-3">
          {hasMessages ? (
            <>
              {visibleLines.map((line) => renderLine(line))}
              {!busy && lastAgentEdit !== null ? (
                <div className="flex items-center gap-1">
                  <Button size="sm" variant="ghost" onClick={undoLastAgentEdit}>
                    <Undo2Icon />
                    <span>{t("chat.undoTurn")}</span>
                  </Button>
                </div>
              ) : null}
              {showThinking ? (
                <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
                  <Spinner className="size-3" />
                  <span>{t("chat.thinking")}</span>
                </div>
              ) : null}
            </>
          ) : (
            <div className="flex flex-col gap-2 py-1">
              <p className="text-[11px] text-subtle-foreground">{t("chat.emptyHint")}</p>
              <div className="flex flex-col gap-1.5">
                {promptExamples.map((example) => (
                  <button
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-lg border border-border bg-surface px-2.5 py-2 text-left text-xs text-foreground transition-colors hover:bg-muted"
                    key={example}
                    type="button"
                    onClick={() => {
                      setDraft(example);
                      textareaRef.current?.focus();
                    }}
                  >
                    <span className="min-w-0 flex-1">{example}</span>
                    <ArrowRightIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0 text-subtle-foreground"
                    />
                  </button>
                ))}
              </div>
            </div>
          )}
          <div ref={bottomAnchorRef} />
        </div>
      </ScrollArea>

      {!hasApiKey ? (
        <div className="mx-2.5 mb-2 flex items-center justify-between gap-2 rounded-md border border-border bg-muted px-2.5 py-1.5">
          <span className="truncate text-[11px] text-muted-foreground">
            {t("chat.needApiKey")}
          </span>
          <Button size="sm" variant="secondary" onClick={() => setSettingsOpen(true)}>
            {t("chat.openSettings")}
          </Button>
        </div>
      ) : null}

      {attachedName !== null ? (
        <div className="mx-2.5 mb-1.5 flex items-center justify-between gap-2 rounded-md border border-border bg-muted px-2 py-1 text-[11px]">
          <span className="truncate text-foreground">{attachedName}</span>
          <button
            aria-label={t("chat.removeImage")}
            className="cursor-pointer text-muted-foreground hover:text-foreground"
            type="button"
            onClick={clearAttachedFile}
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      <form
        className="mx-2.5 mb-2.5 flex flex-col gap-1 rounded-lg border border-border bg-muted p-1.5 focus-within:border-primary focus-within:bg-surface focus-within:ring-1 focus-within:ring-primary"
        onSubmit={handleSubmit}
      >
        <input
          accept="image/*"
          className="hidden"
          ref={fileInputRef}
          type="file"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            if (file !== undefined) {
              attachFile(file);
            }
            event.currentTarget.value = "";
          }}
        />
        <Textarea
          className="min-h-10 border-0 bg-transparent px-1.5 py-1 hover:bg-transparent focus-visible:border-transparent focus-visible:ring-0"
          placeholder={t("chat.placeholder")}
          ref={textareaRef}
          rows={2}
          value={draft}
          onChange={(event) => setDraft(event.currentTarget.value)}
          onKeyDown={handleComposerKeyDown}
        />
        <div className="flex items-center justify-between gap-1">
          <Button
            aria-label={t("chat.attachImage")}
            size="icon"
            variant="ghost"
            onClick={() => fileInputRef.current?.click()}
          >
            <ImagePlusIcon />
          </Button>
          {busy ? (
            <Button
              aria-label={t("chat.stop")}
              size="icon"
              variant="secondary"
              onClick={interruptChat}
            >
              <SquareIcon />
            </Button>
          ) : (
            <Button aria-label={t("chat.send")} size="icon" type="submit" variant="primary">
              <ArrowUpIcon />
            </Button>
          )}
        </div>
      </form>
    </div>
  );
}
