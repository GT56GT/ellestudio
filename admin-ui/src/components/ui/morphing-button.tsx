"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { motionTransitions } from "@/lib/motion-tokens";

export type ButtonStatus = "idle" | "loading" | "success" | "error";

export interface MorphingButtonProps
  extends Omit<React.ComponentProps<"button">, "onAnimationStart" | "onDrag" | "onDragEnd" | "onDragStart" | "style" | "children"> {
  /** Current state: the label morphs between them. */
  status?: ButtonStatus;
  idleText: string;
  loadingText?: string;
  successText?: string;
  errorText?: string;
  /** `primary` is the page's one main action; `secondary` is an outlined button. */
  variant?: "primary" | "secondary";
  idleIcon?: React.ReactNode;
}

const variants = {
  primary: "border-transparent bg-action text-on-action",
  secondary: "border-input bg-surface text-fg hover:bg-page",
};

/**
 * A button whose label morphs through Save, Saving, Saved. Announced politely: the label
 * sits in a live region. It is disabled while loading so it can't be pressed twice.
 */
export function MorphingButton({
  status = "idle",
  idleText,
  loadingText = "Saving…",
  successText = "Saved",
  errorText = "Couldn't save",
  variant = "primary",
  idleIcon,
  disabled,
  className,
  ...props
}: MorphingButtonProps) {
  const reduce = useReducedMotion();
  const t = reduce ? { duration: 0 } : motionTransitions.springSnappy;
  const move = reduce ? 0 : 6;

  const face = {
    idle: { icon: idleIcon, text: idleText },
    loading: { icon: <Loader2 aria-hidden className="size-4 animate-spin" />, text: loadingText },
    success: { icon: <Check aria-hidden className="size-4" />, text: successText },
    error: { icon: <AlertCircle aria-hidden className="size-4" />, text: errorText },
  }[status];

  return (
    <motion.button
      type="button"
      whileTap={disabled || status === "loading" || reduce ? undefined : { scale: 0.97 }}
      transition={t}
      disabled={disabled || status === "loading"}
      className={cn(
        "relative inline-flex h-11 min-w-32 items-center justify-center overflow-hidden rounded-sm border px-4 text-base font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50",
        variants[variant],
        className,
      )}
      {...props}
    >
      <span aria-live="polite" className="flex items-center">
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={status}
            initial={{ opacity: 0, y: move }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -move }}
            transition={t}
            className="flex items-center gap-2"
          >
            {face.icon}
            {face.text}
          </motion.span>
        </AnimatePresence>
      </span>
    </motion.button>
  );
}
