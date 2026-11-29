"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/cn";

export interface NotFoundProps extends Omit<React.ComponentProps<"section">, "title"> {
  code?: string;
  title?: string;
  description?: React.ReactNode;
  /** The one way out. Shown when both label and handler are given. */
  actionLabel?: string;
  onAction?: () => void;
}

/** The page for a route that doesn't exist: a large code, a plain sentence, one way back. */
export function NotFound({
  code = "404",
  title = "Page not found",
  description,
  actionLabel,
  onAction,
  className,
  ...props
}: NotFoundProps) {
  const reduce = useReducedMotion();
  return (
    <section className={cn("grid place-items-center px-4 py-16", className)} {...props}>
      <motion.div
        initial={reduce ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
        className="flex max-w-md flex-col items-center gap-3 text-center"
      >
        <p aria-hidden className="text-hero font-title text-accent">
          {code}
        </p>
        <h1 className="text-xl font-title text-fg">{title}</h1>
        {description && <p className="break-all text-base text-muted">{description}</p>}
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="mt-3 h-11 rounded-lg bg-action px-5 text-base font-label text-on-action outline-hidden transition-opacity duration-120 hover:opacity-90 focus-visible:ring-2 focus-visible:ring-brand"
          >
            {actionLabel}
          </button>
        )}
      </motion.div>
    </section>
  );
}
