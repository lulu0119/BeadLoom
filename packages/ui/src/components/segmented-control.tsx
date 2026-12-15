"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import type * as React from "react";
import { cn } from "../utils";

export function SegmentedControl({
  className,
  children,
  ...props
}: TabsPrimitive.Root.Props): React.ReactElement {
  return (
    <TabsPrimitive.Root
      className={cn("inline-flex", className)}
      data-slot="segmented-control"
      {...props}
    >
      <TabsPrimitive.List className="relative z-0 inline-flex w-full items-center gap-0.5 rounded-md bg-muted p-0.5">
        {children}
        <TabsPrimitive.Indicator className="pointer-events-none absolute top-0.5 bottom-0.5 left-0 -z-1 w-[var(--active-tab-width)] translate-x-[var(--active-tab-left)] rounded-[4px] bg-surface shadow-2xs ring-1 ring-black/6 transition-[transform,width] duration-150 ease-out" />
      </TabsPrimitive.List>
    </TabsPrimitive.Root>
  );
}

export function SegmentedControlItem({
  className,
  ...props
}: TabsPrimitive.Tab.Props): React.ReactElement {
  return (
    <TabsPrimitive.Tab
      className={cn(
        "inline-flex h-6 flex-1 cursor-pointer items-center justify-center rounded-[4px] px-2.5 text-xs font-medium whitespace-nowrap text-muted-foreground outline-none transition-colors select-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 data-active:text-foreground",
        className
      )}
      data-slot="segmented-control-item"
      {...props}
    />
  );
}
