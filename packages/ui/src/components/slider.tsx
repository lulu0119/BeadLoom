"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";
import type * as React from "react";
import { cn } from "../utils";

export function Slider({
  className,
  thumbLabel,
  ...props
}: SliderPrimitive.Root.Props & {
  thumbLabel?: string;
}): React.ReactElement {
  return (
    <SliderPrimitive.Root
      className={cn("w-full", className)}
      data-slot="slider"
      {...props}
    >
      <SliderPrimitive.Control className="flex w-full cursor-pointer items-center py-2 touch-none select-none data-disabled:pointer-events-none data-disabled:opacity-50">
        <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-input">
          <SliderPrimitive.Indicator className="h-full rounded-full bg-foreground" />
          <SliderPrimitive.Thumb
            aria-label={thumbLabel}
            className="block size-3.5 rounded-full border border-input bg-surface shadow-xs/5 outline-none transition-[box-shadow,transform] hover:scale-110 focus-visible:ring-[3px] focus-visible:ring-ring/24"
          />
        </SliderPrimitive.Track>
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  );
}
