"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

export type SkeletonProps = React.ComponentProps<"div">;

/** A quiet placeholder block with a slow light sweep (still when motion is reduced). Size it with className. */
export function Skeleton({ className, ...props }: SkeletonProps) {
  const reduce = useReducedMotion();
  return (
    <div aria-hidden className={cn("relative overflow-hidden rounded-sm bg-line", className)} {...props}>
      {!reduce && (
        <motion.span
          className="absolute inset-0 bg-linear-to-r from-transparent via-surface/60 to-transparent"
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity, repeatDelay: 0.2 }}
        />
      )}
    </div>
  );
}

const WIDTHS = ["100%", "94%", "98%", "88%"];

/** Lines of text, the last one shorter. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("space-y-2", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className="h-4" style={{ width: i === lines - 1 && lines > 1 ? "62%" : WIDTHS[i % WIDTHS.length] }} />
      ))}
    </div>
  );
}

export interface SkeletonRevealProps {
  loading: boolean;
  skeleton: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}

/**
 * Swap a skeleton for the real content, which fades in and rises a little. Make the skeleton
 * about the same size as the content so nothing jumps.
 */
export function SkeletonReveal({ loading, skeleton, children, className }: SkeletonRevealProps) {
  const reduce = useReducedMotion();
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.div
            key="skeleton"
            role="status"
            aria-busy="true"
            aria-label="Loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reduce ? 0 : 0.12 }}
          >
            {skeleton}
          </motion.div>
        ) : (
          <motion.div
            key="content"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: [0.32, 0.72, 0, 1] }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
