"use client";

import * as React from "react";
import { animate, motion, useMotionValue, useReducedMotion, useTransform } from "framer-motion";
import { cn } from "@/lib/cn";

export interface StretchSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** What the switch does. Also its spoken name. */
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

// Track 44 x 24 with a 1 px border leaves 42 x 22 inside; a 16 px thumb sits 4 px from each end.
const TRAVEL = 18;

/**
 * A switch whose thumb stretches while it is pressed and then slides to its side in 200 ms (no
 * motion with reduced motion). The row is at least 44 px tall, and so is the touch target.
 */
export function StretchSwitch({ checked, onChange, label, description, disabled, className }: StretchSwitchProps) {
  const labelId = React.useId();
  const descId = React.useId();
  const reduce = useReducedMotion();
  const x = useMotionValue(checked ? TRAVEL : 0);
  const [pressed, setPressed] = React.useState(false);

  React.useEffect(() => {
    const controls = animate(x, checked ? TRAVEL : 0, { duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] });
    return () => controls.stop();
  }, [checked, reduce, x]);

  const scaleX = useTransform(x, () => (pressed && !reduce ? 1.18 : 1));
  const scaleY = useTransform(x, () => (pressed && !reduce ? 0.86 : 1));

  return (
    <div className={cn("flex min-h-11 items-center justify-between gap-4", disabled && "opacity-50", className)}>
      <div className="min-w-0 flex-1">
        <span id={labelId} className="block text-base text-fg">
          {label}
        </span>
        {description && (
          <span id={descId} className="block text-sm text-muted">
            {description}
          </span>
        )}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onPointerDown={() => setPressed(true)}
        onPointerUp={() => setPressed(false)}
        onPointerCancel={() => setPressed(false)}
        onPointerLeave={() => setPressed(false)}
        onClick={() => onChange(!checked)}
        className="relative inline-flex h-11 w-12 shrink-0 items-center justify-center rounded-full outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:cursor-not-allowed"
      >
        <span
          aria-hidden
          className={cn(
            "flex h-6 w-11 items-center rounded-full border transition-colors duration-200 motion-reduce:transition-none",
            checked ? "border-action bg-action" : "border-input bg-surface",
          )}
        >
          <motion.span style={{ x, scaleX, scaleY }} className={cn("ml-1 block size-4 rounded-full", checked ? "bg-on-action" : "bg-muted")} />
        </span>
      </button>
    </div>
  );
}
