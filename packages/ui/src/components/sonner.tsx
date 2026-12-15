"use client";

import { Toaster as Sonner, type ToasterProps } from "sonner";
import type * as React from "react";

export function Toaster(props: ToasterProps): React.ReactElement {
  return (
    <Sonner
      position="top-center"
      toastOptions={{
        classNames: {
          toast:
            "rounded-lg border border-white/10 bg-neutral-900 px-3 py-2 text-xs text-white shadow-popover",
          actionButton:
            "rounded bg-white/15 px-2 py-1 text-xs font-medium text-white hover:bg-white/25",
          description: "text-[11px] text-neutral-300"
        }
      }}
      {...props}
    />
  );
}
