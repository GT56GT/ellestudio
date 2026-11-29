"use client";

import * as React from "react";
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { ArrowDown, Check, RefreshCw } from "lucide-react";
import { cn } from "@/lib/cn";

export type PullStatus = "idle" | "pulling" | "ready" | "refreshing" | "complete";

export interface PullToRefreshProps {
  /** Fired when a pull passes the threshold and is released. The indicator waits for the promise. */
  onRefresh: () => Promise<unknown> | void;
  /** Pull distance in pixels that triggers a refresh. */
  threshold?: number;
  /** Most the content follows the finger. */
  maxPull?: number;
  disabled?: boolean;
  children: React.ReactNode;
  className?: string;
}

const RESISTANCE = 0.45;
const INDICATOR_H = 40; // the indicator is h-10
const HOLD = 48; // where the content rests while refreshing

const LABEL: Record<PullStatus, string> = {
  idle: "Pull to refresh",
  pulling: "Pull to refresh",
  ready: "Release to refresh",
  refreshing: "Refreshing",
  complete: "Updated",
};

/**
 * Pull the page down from the top to refresh it. Only starts when the page is scrolled to the
 * top, ignores sideways drags and buttons, and always offers a plain Refresh button for
 * keyboards and screen readers. With reduced motion the content stays still and the indicator is a row at the top.
 */
export function PullToRefresh({ onRefresh, threshold = 68, maxPull = 110, disabled = false, children, className }: PullToRefreshProps) {
  const reduce = useReducedMotion();
  const [status, setStatus] = React.useState<PullStatus>("idle");
  const statusRef = React.useRef<PullStatus>("idle");
  const dragging = React.useRef(false);
  const start = React.useRef({ x: 0, y: 0 });
  const pulled = React.useRef(0);
  const raw = useMotionValue(0);
  const spring = useSpring(raw, { stiffness: 380, damping: 28, mass: 0.65 });
  const indicatorOpacity = useTransform(raw, [0, threshold * 0.3, threshold], [0, 0.75, 1]);
  const indicatorY = useTransform(spring, (v) => v - INDICATOR_H);

  const set = React.useCallback((s: PullStatus) => {
    statusRef.current = s;
    setStatus(s);
  }, []);

  const rest = React.useCallback(() => {
    animate(raw, 0, { type: "spring", stiffness: 260, damping: 28, mass: 0.85 });
    pulled.current = 0;
    set("idle");
  }, [raw, set]);

  const refresh = React.useCallback(async () => {
    if (disabled || statusRef.current === "refreshing") return;
    set("refreshing");
    animate(raw, HOLD, { type: "spring", stiffness: 300, damping: 26, mass: 0.75 });
    try {
      await onRefresh();
      set("complete");
      await new Promise((r) => setTimeout(r, reduce ? 600 : 380));
    } catch {
      // The caller says what went wrong; here the content just settles back.
    } finally {
      rest();
    }
  }, [disabled, onRefresh, raw, reduce, rest, set]);

  // One gesture, fed by pointer events for a mouse and by touch events for a finger. A finger needs
  // touch events: the browser takes a vertical touch drag for scrolling and cancels its pointer
  // events, and only a non-passive touchmove can stop the page being dragged while we pull.
  const begin = React.useCallback(
    (target: EventTarget | null, x: number, y: number) => {
      const s = statusRef.current;
      if (disabled || s === "refreshing" || s === "complete" || window.scrollY > 0) return;
      if ((target as HTMLElement | null)?.closest?.("button, a, input, textarea, select, svg[role='img']")) return; // charts keep their own scrubbing
      dragging.current = true;
      start.current = { x, y };
    },
    [disabled],
  );

  const drag = React.useCallback(
    (x: number, y: number, event?: Event) => {
      if (!dragging.current) return;
      const dy = y - start.current.y;
      const dx = x - start.current.x;
      if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 12) return;
      if (dy <= 0 || window.scrollY > 0) {
        raw.set(0);
        pulled.current = 0;
        if (statusRef.current !== "idle") set("idle");
        return;
      }
      if (event?.cancelable) event.preventDefault();
      pulled.current = Math.min(maxPull, maxPull * (1 - Math.exp(-(dy * RESISTANCE) / threshold)));
      if (!reduce) raw.set(pulled.current);
      const next = pulled.current >= threshold ? "ready" : "pulling";
      if (statusRef.current !== next) set(next);
    },
    [maxPull, threshold, raw, reduce, set],
  );

  const end = React.useCallback(() => {
    if (!dragging.current) return;
    dragging.current = false;
    if (statusRef.current === "ready") void refresh();
    else rest();
  }, [refresh, rest]);

  const root = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = root.current;
    if (!el) return;
    const mouse = (e: PointerEvent) => e.pointerType !== "touch";
    const onDown = (e: PointerEvent) => mouse(e) && begin(e.target, e.clientX, e.clientY);
    const onMove = (e: PointerEvent) => mouse(e) && drag(e.clientX, e.clientY);
    const onUp = (e: PointerEvent) => mouse(e) && end();
    const touchDown = (e: TouchEvent) => begin(e.target, e.touches[0].clientX, e.touches[0].clientY);
    const touchMove = (e: TouchEvent) => drag(e.touches[0].clientX, e.touches[0].clientY, e);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("touchstart", touchDown, { passive: true });
    el.addEventListener("touchmove", touchMove, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("touchstart", touchDown);
      el.removeEventListener("touchmove", touchMove);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [begin, drag, end]);

  const showing = status !== "idle";
  const indicator = (
    <div className={cn("flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-3 text-sm text-fg shadow-overlay transition-opacity duration-200", !showing && "opacity-0")}>
      <AnimatePresence mode="wait" initial={false}>
        {status === "refreshing" ? (
          <motion.span key="refreshing" animate={reduce ? undefined : { rotate: 360 }} transition={{ duration: 0.75, repeat: Infinity, ease: "linear" }} className="grid size-4 place-items-center">
            <RefreshCw className="size-4" />
          </motion.span>
        ) : status === "complete" ? (
          <motion.span key="complete" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.12 }} className="grid size-4 place-items-center text-success">
            <Check className="size-4" />
          </motion.span>
        ) : (
          <motion.span key="arrow" animate={{ rotate: status === "ready" ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.2 }} className="grid size-4 place-items-center text-muted">
            <ArrowDown className="size-4" />
          </motion.span>
        )}
      </AnimatePresence>
      {LABEL[status]}
    </div>
  );
  return (
    <div ref={root} aria-busy={status === "refreshing"} className={cn("relative isolate", className)}>
      {reduce ? (
        // The content stays still, so the indicator is a row at the top that opens room for itself.
        showing && (
          <div data-indicator className="flex justify-center pb-3">
            {indicator}
          </div>
        )
      ) : (
        // It rides in the gap the pull opens: its bottom edge follows the content's top edge.
        <motion.div data-indicator aria-hidden style={{ y: indicatorY, opacity: status === "refreshing" || status === "complete" ? 1 : indicatorOpacity }} className="pointer-events-none absolute inset-x-0 top-0 z-0 flex justify-center">
          {indicator}
        </motion.div>
      )}

      <motion.div style={{ y: reduce ? 0 : spring }} className="relative z-10">
        {children}
      </motion.div>

      <button type="button" onClick={() => void refresh()} disabled={disabled || status === "refreshing"} className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-30 focus:h-11 focus:rounded-sm focus:bg-surface focus:px-4 focus:text-sm focus:text-fg focus:outline-hidden focus:ring-2 focus:ring-brand">
        Refresh
      </button>
    </div>
  );
}

export default PullToRefresh;
