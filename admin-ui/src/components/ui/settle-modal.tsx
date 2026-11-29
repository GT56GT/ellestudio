"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface SettleModalProps {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  /** Click on the backdrop closes the modal (default true). */
  closeOnBackdrop?: boolean;
  className?: string;
}

const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * A centred dialog that scales up a little and settles (200 ms), the desktop counterpart of
 * the bottom sheet. Focus moves in (to the first field), Tab stays inside, Escape closes, and
 * focus returns to where it was.
 */
export function SettleModal({
  open,
  onClose,
  title,
  description,
  children,
  closeOnBackdrop = true,
  className,
}: SettleModalProps) {
  const titleId = React.useId();
  const descId = React.useId();
  const panel = React.useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const closeRef = React.useRef(onClose);
  React.useEffect(() => {
    closeRef.current = onClose;
  });

  React.useEffect(() => {
    if (!open) return;
    const before = document.activeElement as HTMLElement | null;
    const first = panel.current?.querySelector<HTMLElement>("textarea,input,select");
    (first ?? panel.current)?.focus({ preventScroll: true });
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
      if (e.key !== "Tab" || !panel.current) return;
      const nodes = panel.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      if (!nodes.length) return e.preventDefault();
      const firstNode = nodes[0];
      const lastNode = nodes[nodes.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === firstNode || at === panel.current)) {
        e.preventDefault();
        lastNode.focus();
      } else if (!e.shiftKey && at === lastNode) {
        e.preventDefault();
        firstNode.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      before?.focus({ preventScroll: true });
    };
  }, [open]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            aria-hidden
            className="absolute inset-0 bg-fg/30"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => closeOnBackdrop && onClose()}
          />
          <motion.div
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descId : undefined}
            tabIndex={-1}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.98, y: 4 }}
            transition={{ duration: reduce ? 0 : 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "relative w-full max-w-md rounded-2xl border border-line bg-surface p-6 text-fg shadow-overlay outline-hidden",
              className,
            )}
          >
            <button
              type="button"
              aria-label="Close"
              onClick={onClose}
              className="absolute right-2 top-2 grid size-11 place-items-center rounded-sm text-muted outline-hidden transition hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
            >
              <X aria-hidden className="size-4" />
            </button>
            <h2 id={titleId} className="pr-10 text-lg font-title">
              {title}
            </h2>
            {description && (
              <div id={descId} className="mt-1 text-sm text-muted">
                {description}
              </div>
            )}
            {children && <div className="mt-4">{children}</div>}
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
