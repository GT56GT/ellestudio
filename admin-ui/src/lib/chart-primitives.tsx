import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { cn } from "@/lib/cn";

// Shared by the stat card, the area chart and the bar chart. Colour comes from the chart-1 to
// chart-6 role tokens only. Tailwind needs whole class names, so each token is spelled out.

export const CHART_STROKE = ["stroke-chart-1", "stroke-chart-2", "stroke-chart-3", "stroke-chart-4", "stroke-chart-5", "stroke-chart-6"];
export const CHART_FILL = ["fill-chart-1", "fill-chart-2", "fill-chart-3", "fill-chart-4", "fill-chart-5", "fill-chart-6"];
export const CHART_TEXT = ["text-chart-1", "text-chart-2", "text-chart-3", "text-chart-4", "text-chart-5", "text-chart-6"];
export const CHART_BG = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5", "bg-chart-6"];

export const clamp = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);

const compactFmt = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const fullFmt = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
export const defaultFormat = (n: number) => fullFmt.format(n);
export const defaultTick = (n: number) => compactFmt.format(n);

// "Nice" step so that step x 4 covers raw x 4
export function niceStep(raw: number) {
  if (!(raw > 0) || !isFinite(raw)) return 1;
  const exp = Math.floor(Math.log10(raw));
  const base = raw / 10 ** exp;
  const nice = base <= 1 ? 1 : base <= 2 ? 2 : base <= 2.5 ? 2.5 : base <= 5 ? 5 : 10;
  return nice * 10 ** exp;
}

/** Container width via ResizeObserver; `initial` is used until it is measured (and where there is no observer). */
export function useElementWidth<T extends HTMLElement>(initial: number) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(initial);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => setWidth(Math.round(el.clientWidth) || initial);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [initial]);
  return [ref, width] as const;
}

/** Clear a hover or tap selection when the user taps outside the chart (touch). */
export function useDismissOutside(ref: RefObject<HTMLElement | null>, open: boolean, close: () => void) {
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, [ref, open, close]);
}

export const TIP_W = 144; // the tooltip is w-36

/** A tooltip over a chart: centred on x, above the point (below it in the top half), kept inside the chart. Never the only way to read a value. */
export function Tooltip({ x, y, width, height, show, children }: { x: number; y: number; width: number; height: number; show: boolean; children: ReactNode }) {
  const left = clamp(x - TIP_W / 2, 0, Math.max(0, width - TIP_W));
  const below = y < height / 2;
  return (
    <div
      aria-hidden
      className={cn(
        "pointer-events-none absolute left-0 top-0 z-10 w-36 rounded-lg border border-line bg-surface p-2 text-xs text-fg shadow-overlay transition-opacity duration-120",
        show ? "opacity-100" : "opacity-0",
      )}
      style={{ transform: `translate(${left}px, ${below ? y + 16 : y - 12}px)${below ? "" : " translateY(-100%)"}` }}
    >
      {children}
    </div>
  );
}
