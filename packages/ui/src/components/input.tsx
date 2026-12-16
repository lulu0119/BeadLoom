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
        "h-8 w-full min-w-0 rounded-lg border border-input bg-surface px-2.5 text-xs text-foreground shadow-xs/5 outline-none ring-ring/24 transition-shadow placeholder:text-subtle-foreground focus-visible:border-ring focus-visible:shadow-none focus-visible:ring-[3px] disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive/48 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:ring-destructive/16",
        className
      )}
      data-slot="input"
      type={type}
      {...props}
    />
  );
}
