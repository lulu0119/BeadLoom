"use client";

import type * as React from "react";
import { cn } from "../utils";

export type TextareaProps = React.ComponentProps<"textarea"> & {
  unstyled?: boolean;
};

export function Textarea({
  className,
  unstyled = false,
  ...props
}: TextareaProps): React.ReactElement {
  return (
    <textarea
      className={cn(
        "w-full min-w-0 resize-none text-xs leading-4.5 text-foreground outline-none placeholder:text-subtle-foreground disabled:pointer-events-none disabled:opacity-50",
        !unstyled &&
          "rounded-lg border border-input bg-surface px-2.5 py-2 shadow-xs/5 ring-ring/24 transition-shadow focus-visible:border-ring focus-visible:shadow-none focus-visible:ring-[3px]",
        className
      )}
      data-slot="textarea"
      {...props}
    />
  );
}
