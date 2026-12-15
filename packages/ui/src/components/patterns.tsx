"use client";

import { SearchIcon, XIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "../utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

export function FloatingPanel({
  side,
  className,
  children,
  ...props
}: React.ComponentProps<"aside"> & {
  side: "left" | "right";
}): React.ReactElement {
  return (
    <aside
      className={cn(
        "absolute inset-y-2.5 z-10 flex min-h-0 flex-col overflow-hidden rounded-[13px] bg-surface text-foreground shadow-panel",
        side === "left" ? "left-2.5 w-[244px]" : "right-2.5 w-[304px]",
        className
      )}
      data-slot="floating-panel"
      {...props}
    >
      {children}
    </aside>
  );
}

export function FloatingPill({
  side,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  side: "left" | "right";
}): React.ReactElement {
  return (
    <div
      className={cn(
        "absolute top-2.5 z-12 inline-flex h-10 items-center gap-1 rounded-[13px] bg-surface px-1.5 text-foreground shadow-panel",
        side === "left" ? "left-2.5" : "right-2.5",
        className
      )}
      data-slot="floating-pill"
      {...props}
    >
      {children}
    </div>
  );
}

export function FloatingDock({
  className,
  children,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "absolute bottom-3 left-1/2 z-15 inline-flex h-11 -translate-x-1/2 items-center gap-0.5 rounded-[13px] bg-surface px-1.5 text-foreground shadow-toolbar",
        className
      )}
      data-slot="floating-dock"
      role="toolbar"
      {...props}
    >
      {children}
    </div>
  );
}

export function DockToolButton({
  active = false,
  label,
  shortcut,
  className,
  children,
  ...props
}: React.ComponentProps<"button"> & {
  active?: boolean;
  label: string;
  shortcut?: string;
}): React.ReactElement {
  return (
    <Tooltip>
      <TooltipTrigger
        aria-current={active ? "true" : undefined}
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "inline-flex size-8 cursor-pointer items-center justify-center rounded-lg outline-none transition-colors select-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-40 [&_svg]:size-4",
          active
            ? "bg-primary text-primary-foreground"
            : "text-foreground hover:bg-muted active:bg-fill",
          className
        )}
        data-slot="dock-tool-button"
        type="button"
        {...props}
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup side="top">
        <span className="inline-flex items-center gap-1.5">
          <span>{label}</span>
          {shortcut !== undefined ? (
            <kbd className="rounded bg-white/15 px-1 font-mono text-[10px] text-neutral-200">
              {shortcut}
            </kbd>
          ) : null}
        </span>
      </TooltipPopup>
    </Tooltip>
  );
}

export function DockDivider(): React.ReactElement {
  return <span aria-hidden="true" className="mx-1 h-4.5 w-px shrink-0 bg-border" />;
}

export function PanelHeader({
  className,
  children,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn(
        "flex h-[42px] shrink-0 items-center gap-1 border-b border-border px-2",
        className
      )}
      data-slot="panel-header"
      {...props}
    >
      {children}
    </div>
  );
}

export function PanelSection({
  title,
  meta,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & {
  title?: React.ReactNode;
  meta?: React.ReactNode;
}): React.ReactElement {
  return (
    <section
      className={cn("flex flex-col gap-2.5 border-b border-border px-4 py-3.5 last:border-b-0", className)}
      data-slot="panel-section"
      {...props}
    >
      {title !== undefined || meta !== undefined ? (
        <div className="flex items-center justify-between gap-2">
          {title !== undefined ? (
            <h2 className="text-[11px] font-semibold leading-4 text-foreground">{title}</h2>
          ) : (
            <span />
          )}
          {meta !== undefined ? (
            <span className="text-[11px] leading-4 text-muted-foreground tabular-nums">{meta}</span>
          ) : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

export function PageShell({
  className,
  children,
  ...props
}: React.ComponentProps<"div">): React.ReactElement {
  return (
    <div
      className={cn("grid h-full min-h-0 flex-1 grid-rows-[48px_minmax(0,1fr)] bg-background text-foreground", className)}
      data-slot="page-shell"
      {...props}
    >
      {children}
    </div>
  );
}

export function PageHeader({
  left,
  right,
  className,
  ...props
}: React.ComponentProps<"header"> & {
  left: React.ReactNode;
  right?: React.ReactNode;
}): React.ReactElement {
  return (
    <header
      className={cn(
        "flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border bg-surface px-4",
        className
      )}
      data-slot="page-header"
      {...props}
    >
      <div className="flex min-w-0 items-center gap-2">{left}</div>
      {right !== undefined ? <div className="flex shrink-0 items-center gap-1.5">{right}</div> : null}
    </header>
  );
}

export function BeadSwatch({
  hex,
  size = "md",
  className
}: {
  hex: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}): React.ReactElement {
  const outerClass =
    size === "sm" ? "size-4" : size === "lg" ? "size-9" : "size-5.5";
  const holeClass =
    size === "sm" ? "inset-[5px]" : size === "lg" ? "inset-[11px]" : "inset-[7px]";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-block shrink-0 rounded-full ring-1 ring-inset ring-black/15",
        outerClass,
        className
      )}
      style={{ backgroundColor: hex }}
    >
      <span
        className={cn(
          "absolute rounded-full bg-surface ring-1 ring-inset ring-black/20",
          holeClass
        )}
      />
    </span>
  );
}

export function SearchInput({
  value,
  onValueChange,
  placeholder,
  ariaLabel,
  clearLabel = "Clear",
  className
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  ariaLabel: string;
  clearLabel?: string;
  className?: string;
}): React.ReactElement {
  return (
    <label
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-md border border-transparent bg-muted px-2 text-muted-foreground transition-colors hover:bg-fill focus-within:border-primary focus-within:bg-surface focus-within:ring-1 focus-within:ring-primary",
        className
      )}
      data-slot="search-input"
    >
      <SearchIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <input
        aria-label={ariaLabel}
        className="w-full min-w-0 bg-transparent text-xs text-foreground outline-none placeholder:text-subtle-foreground"
        placeholder={placeholder}
        type="text"
        value={value}
        onChange={(event) => onValueChange(event.currentTarget.value)}
      />
      {value.length > 0 ? (
        <button
          aria-label={clearLabel}
          className="inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-fill hover:text-foreground"
          type="button"
          onClick={() => onValueChange("")}
        >
          <XIcon className="size-3" />
        </button>
      ) : null}
    </label>
  );
}
