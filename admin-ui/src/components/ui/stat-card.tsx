"use client";

import * as React from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import { CHART_STROKE, CHART_TEXT, clamp, defaultFormat, useDismissOutside, useElementWidth } from "@/lib/chart-primitives";
import { monotonePath, pctText } from "@/lib/dashboard-chart-utils";
import { cn } from "@/lib/cn";

export interface StatCardProps {
  label: string;
  /** The headline number. */
  value: number;
  /** Points for the sparkline, oldest to newest. */
  trend: number[];
  /** Names for each trend point, shown while scrubbing (for example "Nov 12"). */
  trendLabels?: string[];
  /** The previous period's value; the change is computed from it. Without it there is no change pill. */
  previous?: number;
  /** Which direction is good news. Use "down" for limits hit, failures, cost. */
  goodWhen?: "up" | "down";
  /** Text under the number while nothing is scrubbed. */
  period?: string;
  format?: (n: number) => string;
  /** Index into the chart-1 to chart-6 role tokens. */
  tone?: number;
  className?: string;
}

const H = 48;
const PAD_T = 8;
const PAD_B = 6;

/**
 * A figure with its change against the previous period and a sparkline you can scrub with a
 * finger, the mouse or the arrow keys. Scrubbing swaps the figure for that day's.
 */
export function StatCard({ label, value, trend, trendLabels, previous, goodWhen = "up", period, format = defaultFormat, tone = 0, className }: StatCardProps) {
  const [boxRef, width] = useElementWidth<HTMLDivElement>(160);
  const svgRef = React.useRef<SVGSVGElement>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState<number | null>(null);
  useDismissOutside(cardRef, active !== null, React.useCallback(() => setActive(null), []));

  const n = trend.length;
  const min = n ? Math.min(...trend) : 0;
  const span = (n ? Math.max(...trend) : 1) - min || 1;
  const stepX = n > 1 ? width / (n - 1) : 0;
  const pts = trend.map((v, i) => [i * stepX, PAD_T + (1 - (v - min) / span) * (H - PAD_T - PAD_B)] as [number, number]);
  const line = monotonePath(pts);
  const area = n > 1 ? `${line}L${pts[n - 1][0].toFixed(2)} ${H}L0 ${H}Z` : "";

  const change = previous && previous !== 0 ? Math.round(((value - previous) / Math.abs(previous)) * 1000) / 10 : null;
  const good = change === null || change === 0 ? null : goodWhen === "up" ? change > 0 : change < 0;

  const shown = active === null ? value : trend[active];
  const sub = active === null ? period : (trendLabels?.[active] ?? `Point ${active + 1}`);

  const move = (e: React.PointerEvent) => {
    if (n < 2 || !svgRef.current) return;
    const box = svgRef.current.getBoundingClientRect();
    setActive(clamp(Math.round((e.clientX - box.left) / stepX), 0, n - 1));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => clamp((a ?? n - 2) + 1, 0, n - 1));
    else if (e.key === "ArrowLeft") setActive((a) => clamp((a ?? n) - 1, 0, n - 1));
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const name = `${label}: ${format(value)}${change === null ? "" : `, ${change > 0 ? "up" : change < 0 ? "down" : "unchanged"} ${pctText(change)} on the week before`}`;
  const gradient = React.useId();

  return (
    <div
      ref={cardRef}
      tabIndex={0}
      role="group"
      aria-label={name}
      onPointerMove={move}
      onPointerDown={move}
      onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
      onKeyDown={onKey}
      onBlur={() => setActive(null)}
      className={cn("min-w-0 touch-pan-y select-none overflow-hidden rounded-lg border border-line bg-surface pt-4 outline-hidden focus-visible:ring-2 focus-visible:ring-brand", className)}
    >
      <div className="flex items-start justify-between gap-3 px-4">
        <p className="min-h-9 text-sm text-muted">{label}</p>
        {change !== null && (
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full px-2 text-xs font-label",
              good === null && "bg-page text-muted",
              good === true && "bg-success-tint text-success-on-tint",
              good === false && "bg-danger-tint text-danger-on-tint",
            )}
          >
            {change > 0 && <ArrowUp aria-hidden className="size-3" />}
            {change < 0 && <ArrowDown aria-hidden className="size-3" />}
            {pctText(change)}
          </span>
        )}
      </div>
      <p className="mt-2 px-4 text-2xl font-title text-fg">{format(shown)}</p>
      <p className="mt-1 h-4 truncate px-4 text-xs text-muted">{sub}</p>

      <div ref={boxRef} className="mt-3 h-12">
        {n > 1 && (
          <svg ref={svgRef} width={width} height={H} role="img" aria-label={`${label}, from ${format(trend[0])} to ${format(trend[n - 1])}`} className={cn("block overflow-visible", CHART_TEXT[tone])}>
            <defs>
              <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="currentColor" stopOpacity="0.24" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${gradient})`} />
            <path d={line} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={CHART_STROKE[tone]} />
            {active !== null && pts[active] && (
              <g>
                <line x1={pts[active][0]} x2={pts[active][0]} y1={0} y2={H} strokeDasharray="2 3" className="stroke-line" />
                <circle cx={pts[active][0]} cy={pts[active][1]} r={4} strokeWidth={2} className={cn("fill-current stroke-surface", CHART_TEXT[tone])} />
              </g>
            )}
          </svg>
        )}
      </div>
      <p className="sr-only" role="status" aria-live="polite">
        {active !== null ? `${trendLabels?.[active] ?? `Point ${active + 1}`}: ${format(trend[active])}` : ""}
      </p>
    </div>
  );
}
