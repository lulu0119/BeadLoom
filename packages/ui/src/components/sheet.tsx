"use client";

import { Dialog as SheetPrimitive } from "@base-ui/react/dialog";
import { XIcon } from "lucide-react";
import { useRef, type ComponentProps, type ReactElement } from "react";
import { cn } from "../utils";
import { Button } from "./button";

export const Sheet: typeof SheetPrimitive.Root = SheetPrimitive.Root;
export const SheetTrigger: typeof SheetPrimitive.Trigger = SheetPrimitive.Trigger;
export const SheetClose: typeof SheetPrimitive.Close = SheetPrimitive.Close;

type SheetSide = "right" | "bottom";

export function SheetPopup({
  className,
  children,
  side = "right",
  showCloseButton = true,
  closeLabel = "Close",
  initialFocus,
  ...props
}: SheetPrimitive.Popup.Props & {
  side?: SheetSide;
  showCloseButton?: boolean;
  closeLabel?: string;
}): ReactElement {
  const popupRef = useRef<HTMLDivElement>(null);

  return (
    <SheetPrimitive.Portal>
      <SheetPrimitive.Backdrop
        className="fixed inset-0 z-50 bg-black/25 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
        data-slot="sheet-backdrop"
      />
      <SheetPrimitive.Viewport
        className={cn(
          "fixed inset-0 z-50 flex",
          side === "right" ? "justify-end p-2.5" : "items-end"
        )}
      >
        <SheetPrimitive.Popup
          className={cn(
            "relative flex flex-col overflow-hidden border border-border bg-surface text-foreground shadow-popover outline-none transition-[opacity,transform] duration-200 ease-out",
            side === "right" &&
              "h-full w-full max-w-[400px] rounded-[13px] data-ending-style:translate-x-4 data-ending-style:opacity-0 data-starting-style:translate-x-4 data-starting-style:opacity-0",
            side === "bottom" &&
              "max-h-[80dvh] w-full rounded-t-2xl border-b-0 pb-[env(safe-area-inset-bottom,0px)] data-ending-style:translate-y-6 data-ending-style:opacity-0 data-starting-style:translate-y-6 data-starting-style:opacity-0",
            className
          )}
          data-slot="sheet-popup"
          initialFocus={
            initialFocus ??
            ((interactionType) => (interactionType === "keyboard" ? true : popupRef.current))
          }
          ref={popupRef}
          tabIndex={-1}
          {...props}
        >
          {side === "bottom" ? (
            <div className="mx-auto mt-2 mb-1 h-1 w-9 shrink-0 rounded-full bg-fill-strong" />
          ) : null}
          {children}
          {showCloseButton ? (
            <SheetPrimitive.Close
              aria-label={closeLabel}
              className="absolute top-2.5 right-2.5"
              render={<Button size="icon" variant="ghost" />}
            >
              <XIcon />
            </SheetPrimitive.Close>
          ) : null}
        </SheetPrimitive.Popup>
      </SheetPrimitive.Viewport>
    </SheetPrimitive.Portal>
  );
}

export function SheetHeader({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn("flex h-[46px] shrink-0 items-center border-b border-border px-4 pr-11", className)}
      data-slot="sheet-header"
      {...props}
    />
  );
}

export function SheetTitle({
  className,
  ...props
}: SheetPrimitive.Title.Props): ReactElement {
  return (
    <SheetPrimitive.Title
      className={cn("text-[13px] font-semibold leading-5 text-foreground", className)}
      data-slot="sheet-title"
      {...props}
    />
  );
}

export function SheetDescription({
  className,
  ...props
}: SheetPrimitive.Description.Props): ReactElement {
  return (
    <SheetPrimitive.Description
      className={cn("sr-only", className)}
      data-slot="sheet-description"
      {...props}
    />
  );
}

export function SheetPanel({
  className,
  ...props
}: ComponentProps<"div">): ReactElement {
  return (
    <div
      className={cn("min-h-0 flex-1 overflow-y-auto overscroll-contain", className)}
      data-slot="sheet-panel"
      {...props}
    />
  );
}
