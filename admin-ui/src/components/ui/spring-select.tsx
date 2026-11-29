"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SpringSelectOption {
  value: string;
  label: string;
}

export interface SpringSelectProps {
  options: SpringSelectOption[];
  value: string;
  onChange: (value: string) => void;
  /** What is being chosen: "Sort by". Shown in the button, so it is also its spoken name. */
  label: string;
  className?: string;
}

const spring = { type: "spring", stiffness: 500, damping: 40, mass: 0.6 } as const;

/**
 * A menu of choices that drops from its button on a short spring (a plain fade with reduced
 * motion). Arrow keys move, Enter picks, Escape closes and hands focus back to the button.
 */
export function SpringSelect({ options, value, onChange, label, className }: SpringSelectProps) {
  const id = React.useId();
  const reduce = useReducedMotion();
  const [open, setOpen] = React.useState(false);
  const [active, setActive] = React.useState(0);
  const root = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const list = React.useRef<HTMLUListElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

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
    if (open) list.current?.focus();
  }, [open]);

  const show = () => {
    setActive(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };
  const close = () => {
    setOpen(false);
    button.current?.focus();
  };
  const pick = (o: SpringSelectOption) => {
    if (o.value !== value) onChange(o.value);
    close();
  };
  const key = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") setActive((i) => Math.min(options.length - 1, i + 1));
    else if (e.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(options.length - 1);
    else if (e.key === "Enter" || e.key === " ") pick(options[active]);
    else if (e.key === "Escape" || e.key === "Tab") close();
    else return;
    e.preventDefault();
  };

  return (
    <div ref={root} className={cn("relative min-w-0", className)}>
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => (open ? close() : show())}
        className="flex h-11 w-full items-center gap-2 rounded-sm border border-input bg-surface px-3 text-left text-base text-fg outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
      >
        <span className="shrink-0 text-muted">{label}</span>
        <span className="min-w-0 flex-1 truncate font-label">{current.label}</span>
        <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-muted transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul
            ref={list}
            role="listbox"
            tabIndex={-1}
            aria-label={label}
            aria-activedescendant={`${id}-${active}`}
            onKeyDown={key}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : spring}
            className="absolute right-0 z-30 mt-1 w-max min-w-full max-w-80 rounded-lg border border-line bg-surface p-1 shadow-overlay outline-hidden"
          >
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={o.value === value}
                onClick={() => pick(o)}
                onMouseEnter={() => setActive(i)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-sm px-3 text-base text-fg",
                  i === active && "bg-page",
                )}
              >
                <span>{o.label}</span>
                {o.value === value && <Check aria-hidden className="size-4 shrink-0 text-brand" />}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
