import { LoaderCircleIcon } from "lucide-react";
import type * as React from "react";
import { cn } from "../utils";

export function Spinner({
  className,
  ...props
}: React.ComponentProps<"svg">): React.ReactElement {
  return (
    <LoaderCircleIcon
      aria-label="Loading"
      className={cn("animate-spin", className)}
      role="status"
      {...props}
    />
  );
}
