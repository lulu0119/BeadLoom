"use client";

import { Combobox as ComboboxPrimitive } from "@base-ui/react/combobox";
import { CheckIcon, ChevronsUpDownIcon } from "lucide-react";
import type { ReactElement, ReactNode, Ref } from "react";
import { cn } from "../utils";
import { ScrollArea } from "./scroll-area";

export function Combobox<Value, Multiple extends boolean | undefined = false, Item = Value>(
  props: ComboboxPrimitive.Root.Props<Value, Multiple, Item>
): ReactElement {
  return <ComboboxPrimitive.Root {...props} />;
}

export function ComboboxTrigger({
  className,
  children,
  ...props
}: ComboboxPrimitive.Trigger.Props): ReactElement {
  return (
    <ComboboxPrimitive.Trigger
      className={cn(
        "inline-flex h-8 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-surface px-2.5 text-left text-xs text-foreground shadow-xs/5 outline-none ring-ring/24 transition-shadow select-none hover:bg-accent/50 focus-visible:border-ring focus-visible:shadow-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      data-slot="combobox-trigger"
      {...props}
    >
      {children}
      <ComboboxPrimitive.Icon className="shrink-0 text-muted-foreground" data-slot="combobox-icon">
        <ChevronsUpDownIcon className="size-3.5" />
      </ComboboxPrimitive.Icon>
    </ComboboxPrimitive.Trigger>
  );
}

export function ComboboxInput({
  className,
  startAddon,
  ...props
}: Omit<ComboboxPrimitive.Input.Props, "size"> & {
  startAddon?: ReactNode;
  ref?: Ref<HTMLInputElement>;
}): ReactElement {
  return (
    <ComboboxPrimitive.InputGroup
      className="relative flex w-full items-center text-foreground"
      data-slot="combobox-input-group"
    >
      {startAddon !== undefined ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-2 flex items-center text-muted-foreground [&_svg]:size-3.5"
          data-slot="combobox-start-addon"
        >
          {startAddon}
        </span>
      ) : null}
      <ComboboxPrimitive.Input
        className={cn(
          "h-7 w-full min-w-0 rounded-md border border-input bg-surface px-2 text-xs text-foreground shadow-xs/5 outline-none ring-ring/24 transition-shadow placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:shadow-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50",
          startAddon !== undefined && "ps-7",
          className
        )}
        data-slot="combobox-input"
        {...props}
      />
    </ComboboxPrimitive.InputGroup>
  );
}

export function ComboboxPopup({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  alignOffset,
  align = "start",
  anchor,
  portalProps,
  ...props
}: ComboboxPrimitive.Popup.Props & {
  align?: ComboboxPrimitive.Positioner.Props["align"];
  sideOffset?: ComboboxPrimitive.Positioner.Props["sideOffset"];
  alignOffset?: ComboboxPrimitive.Positioner.Props["alignOffset"];
  side?: ComboboxPrimitive.Positioner.Props["side"];
  anchor?: ComboboxPrimitive.Positioner.Props["anchor"];
  portalProps?: ComboboxPrimitive.Portal.Props;
}): ReactElement {
  return (
    <ComboboxPrimitive.Portal {...portalProps}>
      <ComboboxPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        anchor={anchor}
        className="z-50 select-none"
        data-slot="combobox-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <ComboboxPrimitive.Popup
          className={cn(
            "flex max-h-[min(var(--available-height),20rem)] w-[var(--anchor-width)] max-w-[calc(100vw-24px)] origin-[var(--transform-origin)] flex-col overflow-hidden rounded-xl border border-border bg-surface text-foreground shadow-popover outline-none transition-[opacity,transform] duration-120 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0",
            className
          )}
          data-slot="combobox-popup"
          {...props}
        >
          {children}
        </ComboboxPrimitive.Popup>
      </ComboboxPrimitive.Positioner>
    </ComboboxPrimitive.Portal>
  );
}

export function ComboboxList({
  className,
  ...props
}: ComboboxPrimitive.List.Props): ReactElement {
  return (
    <ScrollArea overscrollContain scrollbarGutter scrollFade>
      <ComboboxPrimitive.List
        className={cn("not-empty:scroll-py-1 not-empty:p-1", className)}
        data-slot="combobox-list"
        {...props}
      />
    </ScrollArea>
  );
}

export function ComboboxItem({
  className,
  children,
  ...props
}: ComboboxPrimitive.Item.Props): ReactElement {
  return (
    <ComboboxPrimitive.Item
      className={cn(
        "grid min-h-7 cursor-pointer grid-cols-[14px_minmax(0,1fr)] items-center gap-2 rounded-md px-2 py-1 text-xs text-foreground outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent",
        className
      )}
      data-slot="combobox-item"
      {...props}
    >
      <ComboboxPrimitive.ItemIndicator className="col-start-1 text-foreground">
        <CheckIcon className="size-3.5" />
      </ComboboxPrimitive.ItemIndicator>
      <div className="col-start-2 min-w-0">{children}</div>
    </ComboboxPrimitive.Item>
  );
}

export function ComboboxEmpty({
  className,
  ...props
}: ComboboxPrimitive.Empty.Props): ReactElement {
  return (
    <ComboboxPrimitive.Empty
      className={cn(
        "not-empty:px-3 not-empty:py-4 text-center text-xs text-muted-foreground empty:hidden",
        className
      )}
      data-slot="combobox-empty"
      {...props}
    />
  );
}
