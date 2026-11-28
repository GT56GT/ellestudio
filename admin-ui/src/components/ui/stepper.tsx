"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";

export interface Step {
  title: string;
}

export interface StepperProps {
  steps: Step[];
  /** Zero-based index of the active step. */
  current: number;
  /** Makes completed steps pressable, so the admin can go back. */
  onStepChange?: (index: number) => void;
  /** The list's name for screen readers. */
  label?: string;
  className?: string;
}

/**
 * A row of numbered steps: done (a check), current (ringed), upcoming (muted). The number or
 * check is never the only signal: the title is always shown and a done step says "completed".
 * The ring moves to the next step in 200 ms and the line fills in 320 ms (at once with reduced
 * motion). Completed steps are buttons 44 px tall; the others are plain text.
 */
export function Stepper({ steps, current, onStepChange, label = "Progress", className }: StepperProps) {
  const uid = React.useId();
  const reduce = useReducedMotion();
  const last = steps.length - 1;

  return (
    <ol aria-label={label} className={cn("flex w-full items-center", className)}>
      {steps.map((step, i) => {
        const state = i < current ? "complete" : i === current ? "current" : "upcoming";
        const pressable = !!onStepChange && state === "complete";

        const body = (
          <>
            <span
              className={cn(
                "relative grid size-7 shrink-0 place-items-center rounded-full border text-xs font-label tabular-nums transition-colors duration-200 motion-reduce:transition-none",
                state === "complete" && "border-transparent bg-action text-on-action",
                state === "current" && "border-brand text-fg",
                state === "upcoming" && "border-input text-muted",
              )}
            >
              {state === "current" && (
                <motion.span
                  layoutId={`${uid}-ring`}
                  transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
                  className="absolute -inset-1 rounded-full border border-brand"
                />
              )}
              {state === "complete" ? <Check aria-hidden className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cn("truncate text-sm", state === "upcoming" ? "text-muted" : "font-label text-fg")}>
              {step.title}
              {state === "complete" && <span className="sr-only"> (completed)</span>}
            </span>
          </>
        );

        return (
          <li key={step.title} aria-current={state === "current" ? "step" : undefined} className={cn("flex items-center", i < last && "flex-1")}>
            {pressable ? (
              <button
                type="button"
                onClick={() => onStepChange(i)}
                className="flex min-h-11 items-center gap-2 rounded-sm px-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-brand"
              >
                {body}
              </button>
            ) : (
              <div className="flex min-h-11 items-center gap-2 px-1">{body}</div>
            )}
            {i < last && (
              <span aria-hidden className="relative mx-2 h-px flex-1 overflow-hidden bg-line">
                <motion.span
                  initial={false}
                  animate={{ scaleX: i < current ? 1 : 0 }}
                  transition={{ duration: reduce ? 0 : 0.32, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 origin-left bg-brand"
                />
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export interface StepPanelsProps {
  current: number;
  /** One child per step, in order. Only the current one is mounted. */
  children: React.ReactNode;
  className?: string;
}

/** Shows the current step's panel. It fades and slides in from the side you are travelling toward, in 200 ms. */
export function StepPanels({ current, children, className }: StepPanelsProps) {
  const reduce = useReducedMotion();
  const panels = React.Children.toArray(children);
  const prev = React.useRef(current);
  const dir = current >= prev.current ? 1 : -1;
  React.useEffect(() => {
    prev.current = current;
  }, [current]);

  return (
    <div className={className}>
      <motion.div
        key={current}
        initial={reduce ? false : { opacity: 0, x: dir * 16 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
      >
        {panels[current]}
      </motion.div>
    </div>
  );
}
