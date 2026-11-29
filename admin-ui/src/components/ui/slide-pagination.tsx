"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SlidePaginationProps {
  pageCount: number;
  /** The page shown, from 1. */
  page: number;
  onChange: (page: number) => void;
  /** Pages shown each side of the current one. Use 0 on a phone. */
  siblings?: number;
  className?: string;
}

const spring = { type: "spring", stiffness: 500, damping: 40, mass: 0.6 } as const;

// 1 … 4 5 6 … 20: the ends and the neighbourhood of the current page.
function pagesFor(page: number, count: number, siblings: number): (number | "gap")[] {
  const keep = new Set([1, count]);
  for (let p = page - siblings; p <= page + siblings; p++) if (p >= 1 && p <= count) keep.add(p);
  const sorted = [...keep].sort((a, b) => a - b);
  const out: (number | "gap")[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

const cell = "grid size-11 place-items-center rounded-sm text-base outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

/** Page numbers with a marker that slides to the page you pick (no slide with reduced motion). */
export function SlidePagination({ pageCount, page, onChange, siblings = 1, className }: SlidePaginationProps) {
  const reduce = useReducedMotion();
  const marker = React.useId();
  const go = (p: number) => onChange(Math.min(pageCount, Math.max(1, p)));
  return (
    <nav aria-label="Pages" className={cn("flex items-center gap-1", className)}>
      <button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => go(page - 1)} className={cn(cell, "border border-input text-fg disabled:opacity-50")}>
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      {pagesFor(page, pageCount, siblings).map((p, i) =>
        p === "gap" ? (
          <span key={`gap-${i}`} aria-hidden className="grid size-11 place-items-center text-muted">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            onClick={() => go(p)}
            className={cn(cell, "group relative", p === page ? "text-on-action" : "text-fg hover:bg-page")}
          >
            {p === page && <motion.span layoutId={marker} transition={reduce ? { duration: 0 } : spring} className="absolute inset-0 rounded-sm bg-action group-focus-visible:inset-ring-2 group-focus-visible:inset-ring-on-action" />}
            <span className="relative">{p}</span>
          </button>
        ),
      )}
      <button type="button" aria-label="Next page" disabled={page >= pageCount} onClick={() => go(page + 1)} className={cn(cell, "border border-input text-fg disabled:opacity-50")}>
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </nav>
  );
}
