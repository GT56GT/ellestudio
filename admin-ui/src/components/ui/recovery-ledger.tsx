"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";

export interface LedgerDiffLine {
  kind: "removed" | "added";
  text: string;
}

export interface LedgerEntry {
  id: string | number;
  /** The moment as an ISO string, for the machine-readable time. */
  at: string;
  /** The same moment in words. */
  when: string;
  /** What happened, as a sentence. Long values wrap. */
  title: string;
  /** Lines under the title: a reason, where it came from, a link. */
  notes?: React.ReactNode[];
  /** What changed, line by line. An entry with lines gets a button that shows them. */
  diff?: LedgerDiffLine[];
}

export interface RecoveryLedgerProps {
  entries: LedgerEntry[];
  /** The list's name for screen readers. */
  label: string;
  className?: string;
}

const marks = { removed: { sign: "−", word: "Removed", tone: "bg-danger-tint text-danger-on-tint" }, added: { sign: "+", word: "Added", tone: "bg-success-tint text-success-on-tint" } } as const;

/**
 * A read-only log of changes, newest first, on a timeline. An entry that changed something has a
 * button that opens what moved: a removed line for the old value and an added line for the new
 * one, so the change never rests on colour alone. There is no way to roll anything back from
 * here. The panel opens in 200 ms (at once with reduced motion). Every value wraps, so nothing
 * scrolls sideways on a phone.
 */
export function RecoveryLedger({ entries, label, className }: RecoveryLedgerProps) {
  const reduce = useReducedMotion();
  const base = React.useId();
  const [open, setOpen] = React.useState<Set<string | number>>(new Set());
  const toggle = (id: string | number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <div className={cn("relative", className)}>
      <span aria-hidden className="absolute inset-y-4 left-2 w-px bg-line" />
      <ol aria-label={label} className="relative space-y-3">
        {entries.map((e) => {
          const isOpen = open.has(e.id);
          const panelId = `${base}-${String(e.id).replace(/\W/g, "_")}`;
          return (
            <li key={e.id} className="relative min-w-0 pl-8">
              <span aria-hidden className="absolute left-0 top-5 size-4 rounded-full border-2 border-input bg-page" />
              <div className="min-w-0 rounded-lg border border-line bg-surface p-4">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
                  <p className="min-w-0 wrap-anywhere text-base font-label text-fg">{e.title}</p>
                  <time dateTime={e.at} className="shrink-0 text-sm text-muted sm:whitespace-nowrap">
                    {e.when}
                  </time>
                </div>
                {e.notes?.map((note, i) => (
                  <p key={i} className="mt-1 min-w-0 wrap-anywhere text-sm text-muted">
                    {note}
                  </p>
                ))}
                {e.diff && (
                  <>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={isOpen ? panelId : undefined}
                      aria-label={`${isOpen ? "Hide" : "Show"} changes: ${e.title}`}
                      onClick={() => toggle(e.id)}
                      className="-ml-3 mt-2 inline-flex h-11 items-center gap-1 rounded-sm px-3 text-base font-label text-accent outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand"
                    >
                      <ChevronRight aria-hidden className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", isOpen && "rotate-90")} />
                      {isOpen ? "Hide changes" : "Show changes"}
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          key="panel"
                          id={panelId}
                          initial={reduce ? false : { height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
                          transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
                          className="overflow-hidden"
                        >
                          {e.diff.length === 0 ? (
                            <p className="pt-2 text-sm text-muted">Nothing changed.</p>
                          ) : (
                            <ul className="mt-2 space-y-1 rounded-sm border border-line bg-page p-2 text-sm">
                              {e.diff.map((d, i) => (
                                <li key={i} className={cn("flex min-w-0 gap-2 rounded-sm px-2 py-1", marks[d.kind].tone)}>
                                  <span aria-hidden className="shrink-0">
                                    {marks[d.kind].sign}
                                  </span>
                                  <span className="sr-only">{marks[d.kind].word}: </span>
                                  <span className="min-w-0 whitespace-pre-wrap wrap-anywhere">{d.text}</span>
                                </li>
                              ))}
                            </ul>
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
