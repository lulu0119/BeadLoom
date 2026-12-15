"use client";

import type * as React from "react";
import { cn } from "../utils";

export type TextareaProps = React.ComponentProps<"textarea">;

export function Textarea({
  className,
  ...props
}: TextareaProps): React.ReactElement {
  return (
    <textarea
      className={cn(
        "w-full min-w-0 resize-none rounded-md border border-transparent bg-muted px-2.5 py-2 text-xs leading-4.5 text-foreground outline-none transition-colors placeholder:text-subtle-foreground hover:bg-fill focus-visible:border-primary focus-visible:bg-surface focus-visible:ring-1 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50",
        className
      )}
      data-slot="textarea"
      {...props}
    />
  );
}
