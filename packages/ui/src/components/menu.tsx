"use client";

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import type * as React from "react";
import { cn } from "../utils";

export const Menu: typeof MenuPrimitive.Root = MenuPrimitive.Root;
export const MenuTrigger: typeof MenuPrimitive.Trigger = MenuPrimitive.Trigger;
export const MenuGroup: typeof MenuPrimitive.Group = MenuPrimitive.Group;

export function MenuPopup({
  children,
  className,
  side = "bottom",
  align = "end",
  sideOffset = 6,
  ...props
}: MenuPrimitive.Popup.Props & {
  side?: MenuPrimitive.Positioner.Props["side"];
  align?: MenuPrimitive.Positioner.Props["align"];
  sideOffset?: MenuPrimitive.Positioner.Props["sideOffset"];
}): React.ReactElement {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Positioner align={align} className="z-50" side={side} sideOffset={sideOffset}>
        <MenuPrimitive.Popup
          className={cn(
            "min-w-44 rounded-xl border border-border bg-surface p-1 text-foreground shadow-popover outline-none transition-[opacity,transform] duration-120 data-ending-style:scale-[0.98] data-ending-style:opacity-0 data-starting-style:scale-[0.98] data-starting-style:opacity-0",
            className
          )}
          data-slot="menu-popup"
          {...props}
        >
          {children}
        </MenuPrimitive.Popup>
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

export function MenuItem({
  className,
  variant = "default",
  ...props
}: MenuPrimitive.Item.Props & {
  variant?: "default" | "destructive";
}): React.ReactElement {
  return (
    <MenuPrimitive.Item
      className={cn(
        "flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-xs leading-4 outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent [&_svg]:size-3.5 [&_svg]:shrink-0",
        variant === "destructive"
          ? "text-destructive data-highlighted:bg-destructive-soft"
          : "text-foreground",
        className
      )}
      data-slot="menu-item"
      {...props}
    />
  );
}

export function MenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props): React.ReactElement {
  return (
    <MenuPrimitive.Separator
      className={cn("my-1 h-px bg-border", className)}
      data-slot="menu-separator"
      {...props}
    />
  );
}

export function MenuGroupLabel({
  className,
  ...props
}: MenuPrimitive.GroupLabel.Props): React.ReactElement {
  return (
    <MenuPrimitive.GroupLabel
      className={cn("px-2 py-1 text-[11px] font-medium text-muted-foreground", className)}
      data-slot="menu-group-label"
      {...props}
    />
  );
}

export function MenuShortcut({
  className,
  ...props
}: React.ComponentProps<"span">): React.ReactElement {
  return (
    <span
      className={cn("ml-auto pl-4 font-mono text-[11px] text-subtle-foreground", className)}
      data-slot="menu-shortcut"
      {...props}
    />
  );
}
