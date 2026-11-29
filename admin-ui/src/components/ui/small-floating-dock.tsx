"use client";

// EasyUI `small-floating-dock`, restyled to the role tokens. Pinned to the bottom of the
// phone shell; every item shows its label (hover tooltips do not exist on touch) and is at
// least 44 px tall.
import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";
import { motionTransitions } from "@/lib/motion-tokens";

export interface DockItem {
  id: string;
  icon: React.ReactNode;
  label: string;
  action: () => void;
  badge?: number;
  disabled?: boolean;
}

export interface SmallFloatingDockProps {
  /** 3 to 5 items. */
  items: DockItem[];
  activeId?: string;
  label?: string;
  className?: string;
}

export function SmallFloatingDock({ items, activeId, label = "Main", className }: SmallFloatingDockProps) {
  const reduce = useReducedMotion();
  return (
    <motion.nav
      aria-label={label}
      initial={reduce ? false : { opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduce ? { duration: 0 } : motionTransitions.springSmooth}
      className={cn(
        "fixed bottom-dock left-dock right-dock z-40 mx-auto flex max-w-md items-stretch gap-1 rounded-full border border-line bg-surface p-1 shadow-overlay",
        className,
      )}
    >
      {items.slice(0, 5).map((item) => {
        const active = activeId === item.id;
        return (
          <motion.button
            key={item.id}
            type="button"
            onClick={item.action}
            disabled={item.disabled}
            aria-label={item.label}
            aria-current={active ? "page" : undefined}
            whileTap={reduce ? undefined : { scale: 0.95 }}
            transition={motionTransitions.springSnappy}
            className={cn(
              "relative flex min-h-14 min-w-11 flex-1 flex-col items-center justify-center gap-1 rounded-full text-xs outline-hidden transition-colors duration-120 focus-visible:ring-2 focus-visible:ring-brand",
              item.disabled && "opacity-40",
              active ? "font-label text-accent" : "text-muted",
            )}
          >
            {active && <span aria-hidden className="absolute top-1 h-1 w-6 rounded-full bg-brand" />}
            <span className="grid size-5 place-items-center">{item.icon}</span>
            <span aria-hidden>{item.label}</span>
            {typeof item.badge === "number" && item.badge > 0 && (
              <span className="absolute right-2 top-1 min-w-4 rounded-full bg-danger px-1 text-center text-xs text-surface">{item.badge > 99 ? "99+" : item.badge}</span>
            )}
          </motion.button>
        );
      })}
    </motion.nav>
  );
}
