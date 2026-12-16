"use client";

import type { ReactElement } from "react";
import { Toaster } from "@beadloom/ui";

export function AppToaster(): ReactElement {
  return <Toaster position="top-center" />;
}
