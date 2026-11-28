"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "success" | "warning" | "danger" | "info";

// Status tints carry their own text colour, so every pair passes contrast on both themes.
const tones: Record<BadgeTone, string> = {
  neutral: "bg-page text-muted",
  success: "bg-success-tint text-success-on-tint",
  warning: "bg-warning-tint text-warning-on-tint",
  danger: "bg-danger-tint text-danger-on-tint",
  info: "bg-info-tint text-info-on-tint",
};

export interface BadgeProps extends React.ComponentProps<"span"> {
  tone?: BadgeTone;
  /** A small icon before the word. Warning and danger badges should always have one or a clear word. */
  icon?: React.ReactNode;
}

/** A short status word in a pill. The word is the meaning; colour only backs it up. */
export function Badge({ tone = "neutral", icon, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn("inline-flex h-6 shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs font-label", tones[tone], className)}
      {...props}
    >
      {icon}
      {children}
    </span>
  );
}
