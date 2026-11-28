"use client";

import * as React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Alert } from "@/components/ui/alert";
import { cn } from "@/lib/cn";

export interface LoginProps {
  /** Mark shown above the title. */
  logo?: React.ReactNode;
  title: string;
  description?: string;
  /** Shown as a danger alert above the sign-in control. */
  error?: string | null;
  /** The sign-in control itself (here, Telegram's widget). */
  children: React.ReactNode;
  /** Small print under the control. */
  footer?: React.ReactNode;
  className?: string;
}

/** The sign-in card: mark, title, one sentence, an optional error, the control, small print. */
export function Login({ logo, title, description, error, children, footer, className }: LoginProps) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: [0.32, 0.72, 0, 1] }}
      className={cn("w-full max-w-md rounded-2xl border border-line bg-surface p-6", className)}
    >
      {logo}
      <h1 className="mt-4 text-xl font-title text-fg">{title}</h1>
      {description && <p className="mt-1 text-base text-muted">{description}</p>}
      {error && (
        <Alert tone="danger" className="mt-5">
          {error}
        </Alert>
      )}
      <div className="mt-5">{children}</div>
      {footer && <p className="mt-5 text-sm text-muted">{footer}</p>}
    </motion.div>
  );
}
