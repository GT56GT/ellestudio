"use client";

import * as React from "react";
import { CHART_FILL, CHART_TEXT, Tooltip, clamp, defaultFormat, defaultTick, niceStep, useDismissOutside, useElementWidth } from "@/lib/chart-primitives";
import { cn } from "@/lib/cn";

export interface BarSeries {
  key: string;
  label: string;
  /** Index into the chart-1 to chart-6 role tokens. Defaults to the series' position. */
  tone?: number;
}
export type BarDatum = { label: string } & Record<string, string | number>;

export interface BarChartProps {
  data: BarDatum[];
  series: BarSeries[];
  height?: number;
  formatValue?: (n: number) => string;
  ariaLabel: string;
  className?: string;
}

const M = { top: 8, right: 6, bottom: 26, left: 36 };

// A bar with a rounded top.
function barPath(x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.max(0, Math.min(r, w / 2, h));
  return `M${x} ${y + h}V${y + rr}Q${x} ${y} ${x + rr} ${y}H${x + w - rr}Q${x + w} ${y} ${x + w} ${y + rr}V${y + h}Z`;
}

/**
 * Bars by category, side by side when there is more than one series. Touch or hover a category
 * to read it; the same numbers are in a table for screen readers. Hand-drawn SVG.
 */
export function BarChart({ data, series, height = 220, formatValue = defaultFormat, ariaLabel, className }: BarChartProps) {
  const [boxRef, width] = useElementWidth<HTMLDivElement>(320);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState<number | null>(null);
  useDismissOutside(wrapRef, active !== null, React.useCallback(() => setActive(null), []));

  const n = data.length;
  if (!n) return <p className="py-10 text-center text-sm text-muted">No data yet.</p>;

  const val = (d: BarDatum, k: string) => {
    const v = d[k];
    return typeof v === "number" && Number.isFinite(v) ? Math.max(0, v) : 0;
  };
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => val(d, s.key))));
  const step = Math.max(1, niceStep(max / 4));
  const top = step * 4;
  const iw = Math.max(10, width - M.left - M.right);
  const ih = height - M.top - M.bottom;
  const base = M.top + ih;
  const stepX = iw / n;
  const k = series.length;
  const gap = 3;
  const barW = clamp((stepX * 0.7 - gap * (k - 1)) / k, 3, 40);
  const groupW = barW * k + gap * (k - 1);
  const toneOf = (i: number) => series[i].tone ?? i;

  const move = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    setActive(clamp(Math.floor((e.clientX - box.left) / (box.width / n)), 0, n - 1));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => clamp((a ?? -1) + 1, 0, n - 1));
    else if (e.key === "ArrowLeft") setActive((a) => clamp((a ?? n) - 1, 0, n - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(n - 1);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const tipTop = active === null ? 0 : base - (Math.max(...series.map((s) => val(data[active], s.key))) / top) * ih;

  return (
    <div ref={boxRef} className={cn("w-full", className)}>
      {k > 1 && (
        <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {series.map((s, i) => (
            <li key={s.key} className="flex items-center gap-2">
              <span aria-hidden className={cn("size-2 rounded-full bg-current", CHART_TEXT[toneOf(i)])} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <div ref={wrapRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          role="img"
          tabIndex={0}
          aria-label={`${ariaLabel}. Use the left and right arrow keys to read each bar.`}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          className="block touch-pan-y select-none overflow-visible rounded-sm outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        >
          {[0, 1, 2, 3, 4].map((t) => {
            const y = base - (t / 4) * ih;
            return (
              <g key={t}>
                <line x1={M.left} x2={width - M.right} y1={y} y2={y} className="stroke-line" />
                <text x={M.left - 8} y={y} textAnchor="end" dominantBaseline="middle" className="fill-muted text-xs">
                  {defaultTick(t * step)}
                </text>
              </g>
            );
          })}

          {active !== null && <rect x={M.left + stepX * active} y={M.top} width={stepX} height={ih} rx={6} className="fill-page" />}

          {data.map((d, i) => {
            const left = M.left + stepX * i + stepX / 2 - groupW / 2;
            return (
              <g key={d.label} className={cn("transition-opacity duration-200", active !== null && active !== i && "opacity-50")}>
                {series.map((s, si) => {
                  const h = (val(d, s.key) / top) * ih;
                  return <path key={s.key} d={barPath(left + si * (barW + gap), base - h, barW, h, Math.min(6, barW / 2))} className={CHART_FILL[toneOf(si)]} />;
                })}
                <text x={M.left + stepX * i + stepX / 2} y={height - 8} textAnchor="middle" className={cn("text-xs", active === i ? "fill-fg" : "fill-muted")}>
                  {d.label}
                </text>
              </g>
            );
          })}

          <rect x={M.left} y={M.top} width={iw} height={ih} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)} />
        </svg>

        <Tooltip x={active === null ? 0 : M.left + stepX * (active + 0.5)} y={tipTop} width={width} height={height} show={active !== null}>
          {active !== null && (
            <>
              <p className="mb-1 font-label text-fg">{data[active].label}</p>
              <ul className="space-y-1">
                {series.map((s, i) => (
                  <li key={s.key} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-muted">
                      <span className={cn("size-2 shrink-0 rounded-full bg-current", CHART_TEXT[toneOf(i)])} />
                      {s.label}
                    </span>
                    <span className="tabular-nums">{formatValue(val(data[active], s.key))}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Tooltip>
      </div>

      <p className="sr-only" role="status" aria-live="polite">
        {active === null ? "" : `${data[active].label}: ${series.map((s) => `${s.label} ${formatValue(val(data[active], s.key))}`).join(", ")}`}
      </p>
      {/* The wrapper does the hiding: a table ignores overflow, so on its own its cells widen the page. */}
      <div className="sr-only">
      <table>
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Category</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.label}>
              <th scope="row">{d.label}</th>
              {series.map((s) => (
                <td key={s.key}>{formatValue(val(d, s.key))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
