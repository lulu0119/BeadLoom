"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import type * as React from "react";

export function Toaster(props: ToasterProps): React.ReactElement {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        unstyled: true,
        classNames: {
          toast:
            "flex w-fit max-w-sm items-center gap-2.5 rounded-lg border border-white/10 bg-neutral-900 px-3 py-2 text-xs text-white shadow-popover",
          error:
            "border-destructive/30 bg-destructive text-white",
          title: "font-medium leading-4",
          actionButton:
            "shrink-0 cursor-pointer rounded bg-white/15 px-2 py-0.5 text-xs font-medium text-white transition-colors hover:bg-white/25",
          description: "text-[11px] text-neutral-300"
        }
      }}
      {...props}
    />
  );
}
