"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleAlert, CircleCheck, Info, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";
import { motionTransitions } from "@/lib/motion-tokens";

export type VelocityToastVariant = "success" | "error" | "info";

const variants: Record<VelocityToastVariant, { Icon: LucideIcon; icon: string }> = {
  success: { Icon: CircleCheck, icon: "text-success" },
  error: { Icon: CircleAlert, icon: "text-danger" },
  info: { Icon: Info, icon: "text-info" },
};

export interface VelocityToastProps {
  open: boolean;
  onDismiss?: () => void;
  message: string;
  variant?: VelocityToastVariant;
  /** Milliseconds on screen. Hovering or focusing the toast pauses the clock. */
  duration?: number;
  /** Change it to show a new message with a fresh clock while already open. */
  toastKey?: React.Key;
  className?: string;
}

/**
 * One toast, entering with a little velocity and settling. The wrapper stays in the page
 * (empty when closed) so it is a real live region: "status" is polite, "alert" is assertive.
 * Sits above the phone dock; centred at the bottom on larger screens.
 */
export function VelocityToast({
  open,
  onDismiss,
  message,
  variant = "success",
  duration = 4000,
  toastKey,
  className,
}: VelocityToastProps) {
  const reduce = useReducedMotion();
  const [paused, setPaused] = React.useState(false);
  const dismissRef = React.useRef(onDismiss);
  React.useEffect(() => {
    dismissRef.current = onDismiss;
  });

  // A toast that unmounts under the pointer or focus never gets mouseleave/blur (a touch tap
  // never sends mouseleave at all), so the pause must not outlive the toast.
  React.useEffect(() => {
    setPaused(false);
  }, [open, toastKey]);

  React.useEffect(() => {
    if (!open || paused) return;
    const t = setTimeout(() => dismissRef.current?.(), duration);
    return () => clearTimeout(t);
  }, [open, paused, duration, toastKey]);

  const { Icon, icon } = variants[variant];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className="pointer-events-none fixed inset-x-0 bottom-dock z-[60] flex justify-center px-4"
    >
      <AnimatePresence>
        {open && (
          <motion.div
            key={toastKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            transition={reduce ? { duration: 0 } : motionTransitions.springSnappy}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className={cn(
              "pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-lg border border-line bg-surface py-2 pl-4 pr-2 text-base text-fg shadow-overlay",
              className,
            )}
          >
            <Icon aria-hidden className={cn("size-5 shrink-0", icon)} />
            <p className="min-w-0 flex-1 py-1">{message}</p>
            <button
              type="button"
              aria-label="Dismiss notification"
              onClick={() => onDismiss?.()}
              className="grid size-11 shrink-0 place-items-center rounded-sm text-muted outline-hidden transition hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X aria-hidden className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
