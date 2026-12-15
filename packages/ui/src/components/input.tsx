"use client";

import { Input as InputPrimitive } from "@base-ui/react/input";
import type * as React from "react";
import { cn } from "../utils";

export type InputProps = Omit<InputPrimitive.Props, "size">;

export function Input({
  className,
  type = "text",
  ...props
}: InputProps): React.ReactElement {
  return (
    <InputPrimitive
      className={cn(
        "h-8 w-full min-w-0 rounded-md border border-transparent bg-muted px-2.5 text-xs text-foreground outline-none transition-colors placeholder:text-subtle-foreground hover:bg-fill focus-visible:border-primary focus-visible:bg-surface focus-visible:ring-1 focus-visible:ring-primary disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive",
        className
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}
