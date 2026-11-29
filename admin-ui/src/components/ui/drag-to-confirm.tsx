"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { Check, ChevronRight, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { motionTransitions } from "@/lib/motion-tokens";

export interface DragToConfirmProps {
  /** Text along the track, say what will happen: "Slide to ban". */
  label: string;
  /** Text once confirmed. */
  confirmedLabel?: string;
  /** Spoken name of the always-present screen reader button. */
  srLabel?: string;
  tone?: "default" | "danger";
  icon?: "chevron" | "trash";
  /** Controlled: true while the action runs (the handle sits at the end), false resets it. */
  confirmed: boolean;
  disabled?: boolean;
  /** Called when the handle is dragged to the end, Enter is held, or the SR button is pressed. */
  onConfirm: () => void;
  /** Fires only for the drag and the held key, never the SR button. Use it for a haptic. */
  onGesture?: () => void;
  /** How long Enter must be held on the handle. */
  holdMs?: number;
  className?: string;
}

const HANDLE = 44; // px: the touch target minimum
const PAD = 4; // the track's border and padding, both sides, in px

/**
 * Three ways to confirm one risky action, none of them a single stray tap:
 *  1. drag the handle to the end of the track,
 *  2. focus the handle and hold Enter (default 600 ms), the track fills as you hold,
 *  3. press the visually hidden "Confirm" button (for screen readers and switch access,
 *     WCAG 2.5.7, so a drag is never the only way).
 */
export function DragToConfirm({
  label,
  confirmedLabel = "Working…",
  srLabel = "Confirm",
  tone = "default",
  icon = "chevron",
  confirmed,
  disabled = false,
  onConfirm,
  onGesture,
  holdMs = 600,
  className,
}: DragToConfirmProps) {
  const track = React.useRef<HTMLDivElement>(null);
  const [max, setMax] = React.useState(200);
  const x = useMotionValue(0);
  const reduce = useReducedMotion();
  const hold = React.useRef<{ timer: ReturnType<typeof setTimeout>; stop: () => void } | null>(null);
  const hintId = React.useId();
  const danger = tone === "danger";

  React.useEffect(() => {
    const measure = () => {
      if (track.current) setMax(Math.max(40, track.current.offsetWidth - HANDLE - PAD));
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  // The handle follows `confirmed`: at the end while the action runs, back at the start after.
  React.useEffect(() => {
    animate(x, confirmed ? max : 0, reduce ? { duration: 0 } : motionTransitions.springSnappy);
  }, [confirmed, max, reduce, x]);

  const cancelHold = React.useCallback(() => {
    if (!hold.current) return;
    clearTimeout(hold.current.timer);
    hold.current.stop();
    hold.current = null;
    animate(x, 0, reduce ? { duration: 0 } : motionTransitions.springResponsive);
  }, [reduce, x]);
  React.useEffect(() => () => {
    if (hold.current) clearTimeout(hold.current.timer);
  }, []);

  const fire = (gesture: boolean) => {
    if (disabled || confirmed) return;
    if (gesture) onGesture?.();
    onConfirm();
  };

  const startHold = () => {
    if (hold.current || disabled || confirmed) return;
    const fill = reduce ? { stop: () => {} } : animate(x, max, { duration: holdMs / 1000, ease: "linear" });
    hold.current = {
      stop: () => fill.stop(),
      timer: setTimeout(() => {
        hold.current = null;
        fire(true);
      }, holdMs),
    };
  };

  const textOpacity = useTransform(x, [0, max * 0.55], [1, 0]);
  const fillWidth = useTransform(x, (v) => v + HANDLE + PAD);
  const Icon = icon === "trash" ? Trash2 : ChevronRight;

  return (
    <div className={cn("w-full select-none", className)}>
      <div
        ref={track}
        className={cn(
          "relative flex h-12 items-center overflow-hidden rounded-full border border-input bg-page p-px",
          disabled && "opacity-50",
        )}
      >
        <motion.div
          aria-hidden
          style={{ width: fillWidth }}
          className={cn("pointer-events-none absolute inset-y-0 left-0 rounded-full", danger ? "bg-danger-tint" : "bg-line")}
        />
        <motion.span
          aria-hidden
          style={{ opacity: confirmed ? 0 : textOpacity }}
          className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-sm font-label text-muted"
        >
          {label}
        </motion.span>
        {confirmed && (
          <span aria-hidden className={cn("pointer-events-none absolute inset-0 z-10 grid place-items-center text-sm font-label", danger ? "text-danger-on-tint" : "text-fg")}>
            {confirmedLabel}
          </span>
        )}
        <motion.div
          role="slider"
          tabIndex={disabled ? -1 : 0}
          aria-label={label}
          aria-describedby={hintId}
          aria-disabled={disabled}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={confirmed ? 100 : 0}
          aria-keyshortcuts="Enter"
          drag={disabled || confirmed ? false : "x"}
          dragConstraints={{ left: 0, right: max }}
          dragElastic={0.06}
          dragMomentum={false}
          style={{ x, width: HANDLE, height: HANDLE }}
          onDragEnd={() => {
            if (x.get() >= max * 0.85) fire(true);
            else animate(x, 0, reduce ? { duration: 0 } : motionTransitions.springResponsive);
          }}
          onKeyDown={(e: React.KeyboardEvent) => {
            if (e.key !== "Enter") return;
            e.preventDefault();
            if (!e.repeat) startHold();
          }}
          onKeyUp={(e: React.KeyboardEvent) => e.key === "Enter" && cancelHold()}
          onBlur={cancelHold}
          className={cn(
            "relative z-20 grid shrink-0 touch-none place-items-center rounded-full border outline-hidden focus-visible:ring-2 focus-visible:ring-brand",
            confirmed ? (danger ? "border-danger bg-danger text-page" : "border-fg bg-fg text-page") : "border-input bg-surface",
            disabled ? "cursor-not-allowed" : "cursor-grab active:cursor-grabbing",
          )}
        >
          {confirmed ? (
            <Check aria-hidden className="size-5" />
          ) : (
            <Icon aria-hidden className={cn("size-5", danger ? "text-danger" : "text-fg")} />
          )}
        </motion.div>
      </div>
      <span id={hintId} className="sr-only">
        Drag to the end, or hold Enter to confirm.
      </span>
      <button
        type="button"
        className="sr-only focus:not-sr-only focus:mt-2 focus:flex focus:h-11 focus:w-full focus:items-center focus:justify-center focus:rounded-sm focus:border focus:border-input focus:bg-surface focus:text-sm focus:font-label focus:text-fg focus:outline-hidden focus:ring-2 focus:ring-brand"
        disabled={disabled || confirmed} onClick={() => fire(false)}
      >
        {srLabel}
      </button>
    </div>
  );
}
