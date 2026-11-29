"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: string;
  /** Shown in the panel under this tab. */
  content?: React.ReactNode;
  /** A small count beside the label, for example unsaved changes. Zero or empty shows nothing. */
  badge?: number;
  /** Said to screen readers after the label when there is a badge. */
  badgeLabel?: string;
}

export interface AnimatedTabsProps {
  tabs: TabItem[];
  /** The selected tab. Leave out to let the tabs keep their own selection. */
  activeTab?: string;
  defaultTab?: string;
  onChange?: (id: string) => void;
  /** The tab list's name for screen readers. */
  label: string;
  className?: string;
}

/**
 * A row of tabs with a pill that slides under the selected one (200 ms; no slide with reduced
 * motion). Real tabs: a tab list, arrow keys and Home/End move between them, and the panel is
 * tied to its tab. Each tab is 44 px tall and shares the row's width, so four fit on a phone.
 */
export function AnimatedTabs({ tabs, activeTab, defaultTab, onChange, label, className }: AnimatedTabsProps) {
  const uid = React.useId();
  const reduce = useReducedMotion();
  const [own, setOwn] = React.useState(defaultTab ?? tabs[0]?.id ?? "");
  const current = activeTab ?? own;
  const refs = React.useRef(new Map<string, HTMLButtonElement>());

  const select = (id: string) => {
    if (activeTab === undefined) setOwn(id);
    onChange?.(id);
  };

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    select(next.id);
    refs.current.get(next.id)?.focus();
  };

  const active = tabs.find((t) => t.id === current);

  return (
    <div className={cn("space-y-4", className)}>
      <div role="tablist" aria-label={label} className="flex w-full gap-1 rounded-full border border-line bg-page p-1 select-none sm:w-fit">
        {tabs.map((tab, i) => {
          const on = tab.id === current;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                if (el) refs.current.set(tab.id, el);
                else refs.current.delete(tab.id);
              }}
              type="button"
              role="tab"
              id={`${uid}-tab-${tab.id}`}
              aria-selected={on}
              aria-controls={on ? `${uid}-panel-${tab.id}` : undefined}
              tabIndex={on ? 0 : -1}
              onClick={() => select(tab.id)}
              onKeyDown={(e) => onKeyDown(e, i)}
              className={cn(
                "relative inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-3 text-sm font-label outline-hidden transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-brand motion-reduce:transition-none sm:flex-none sm:px-5",
                on ? "text-fg" : "text-muted hover:text-fg",
              )}
            >
              {on && (
                <motion.span
                  layoutId={`${uid}-pill`}
                  transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
                  className="absolute inset-0 rounded-full border border-line bg-surface"
                />
              )}
              <span className="relative">{tab.label}</span>
              {!!tab.badge && (
                <span className="relative rounded-full bg-action px-2 text-xs font-label tabular-nums text-on-action">
                  {tab.badge}
                  {tab.badgeLabel && <span className="sr-only"> {tab.badgeLabel}</span>}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {active && (
        <div key={active.id} role="tabpanel" id={`${uid}-panel-${active.id}`} aria-labelledby={`${uid}-tab-${active.id}`} tabIndex={-1} className="outline-hidden">
          {active.content}
        </div>
      )}
    </div>
  );
}
