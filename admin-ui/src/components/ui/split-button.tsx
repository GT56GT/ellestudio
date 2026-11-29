"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SplitButtonOption {
  value: string;
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  /** A risky choice: shown in the destructive colour. */
  danger?: boolean;
}

export interface SplitButtonProps {
  /** The main action, said as what happens: "Give bonus characters". */
  label: string;
  onClick: () => void;
  options: SplitButtonOption[];
  /** Spoken name of the arrow button. */
  menuLabel?: string;
  disabled?: boolean;
  className?: string;
}

const spring = { type: "spring", stiffness: 500, damping: 40, mass: 0.6 } as const;

/**
 * One main action fused to a menu of related ones. The menu opens on a short spring (a fade with
 * reduced motion); arrow keys move through it, Escape closes it and returns focus to the arrow.
 */
export function SplitButton({ label, onClick, options, menuLabel = "More actions", disabled, className }: SplitButtonProps) {
  const reduce = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const arrow = React.useRef<HTMLButtonElement>(null);
  const items = React.useRef<(HTMLButtonElement | null)[]>([]);

  React.useEffect(() => {
    if (!open) return;
    const outside = (e: MouseEvent | TouchEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", outside);
    document.addEventListener("touchstart", outside);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("touchstart", outside);
    };
  }, [open]);

  React.useEffect(() => {
    if (open) items.current.find((el) => el && el.getAttribute("aria-disabled") !== "true")?.focus();
  }, [open]);

  const close = () => {
    setOpen(false);
    arrow.current?.focus();
  };
  const key = (e: React.KeyboardEvent) => {
    const els = items.current.filter((el): el is HTMLButtonElement => !!el && el.getAttribute("aria-disabled") !== "true");
    const at = els.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") els[(at + 1) % els.length]?.focus();
    else if (e.key === "ArrowUp") els[(at - 1 + els.length) % els.length]?.focus();
    else if (e.key === "Escape" || e.key === "Tab") close();
    else return;
    e.preventDefault();
  };

  const half = "inline-flex h-11 items-center justify-center bg-action text-base font-label text-on-action outline-hidden focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50";
  return (
    <div ref={root} className={cn("relative flex w-full", className)}>
      <button type="button" disabled={disabled} onClick={onClick} className={cn(half, "min-w-0 flex-1 rounded-l-sm px-4")}>
        <span className="truncate">{label}</span>
      </button>
      <button
        ref={arrow}
        type="button"
        aria-label={menuLabel}
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className={cn(half, "w-11 shrink-0 rounded-r-sm border-l border-on-action/30")}
      >
        <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            role="menu"
            aria-label={menuLabel}
            onKeyDown={key}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : spring}
            className="absolute right-0 top-full z-30 mt-1 w-full min-w-56 rounded-lg border border-line bg-surface p-1 shadow-overlay"
          >
            {options.map((o, i) => (
              <button
                key={o.value}
                ref={(el) => {
                  items.current[i] = el;
                }}
                type="button"
                role="menuitem"
                aria-disabled={o.disabled || undefined}
                onClick={() => {
                  if (o.disabled) return;
                  setOpen(false);
                  o.onSelect();
                }}
                className={cn(
                  "flex min-h-11 w-full items-center rounded-sm px-3 text-left text-base outline-hidden focus-visible:bg-page focus-visible:ring-2 focus-visible:ring-brand",
                  o.danger ? "text-destructive" : "text-fg",
                  o.disabled ? "cursor-not-allowed opacity-50" : "hover:bg-page",
                )}
              >
                {o.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
