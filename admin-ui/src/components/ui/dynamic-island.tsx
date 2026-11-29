"use client";

// EasyUI `dynamic-island`, restyled to the role tokens and cut down to its collapsed and
// expanded states: a pill that morphs open to show more, and closes on Escape or an outside
// press. The profile and share states and the avatar it shipped with are gone; the caller
// supplies the leading mark, the label and the detail.
import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

export type DynamicIslandState = "collapsed" | "expanded";

export interface DynamicIslandProps {
  /** Icon or dot shown before the label. */
  leading?: React.ReactNode;
  label: string;
  /** Shown only when expanded. Without it the pill does not expand. */
  detail?: React.ReactNode;
  state?: DynamicIslandState;
  defaultState?: DynamicIslandState;
  onStateChange?: (state: DynamicIslandState) => void;
  className?: string;
}

export function DynamicIsland({ leading, label, detail, state, defaultState = "collapsed", onStateChange, className }: DynamicIslandProps) {
  const [own, setOwn] = React.useState(defaultState);
  const current = state ?? own;
  const expandable = detail !== undefined && detail !== null;
  const open = expandable && current === "expanded";
  const ref = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  const set = React.useCallback(
    (next: DynamicIslandState) => {
      if (state === undefined) setOwn(next);
      onStateChange?.(next);
    },
    [state, onStateChange],
  );

  React.useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) set("collapsed");
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && set("collapsed");
    document.addEventListener("pointerdown", down);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("keydown", key);
    };
  }, [open, set]);

  const spring = reduce ? { duration: 0 } : ({ type: "spring", stiffness: 400, damping: 30, mass: 0.8 } as const);

  return (
    <div ref={ref} className="relative inline-flex">
      <motion.div
        layout
        transition={spring}
        className={cn(
          "inline-flex flex-col overflow-hidden border border-line bg-surface text-fg",
          open ? "rounded-2xl shadow-overlay" : "rounded-full",
          className,
        )}
      >
        <button
          type="button"
          onClick={() => expandable && set(open ? "collapsed" : "expanded")}
          aria-expanded={expandable ? open : undefined}
          className="flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        >
          {leading}
          <span>{label}</span>
        </button>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
              className="border-t border-line px-4 py-3 text-sm text-muted"
            >
              {detail}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}
