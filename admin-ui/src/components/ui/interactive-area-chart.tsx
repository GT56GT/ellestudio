"use client";

import * as React from "react";
import { CHART_FILL, CHART_STROKE, CHART_TEXT, Tooltip, clamp, defaultFormat, defaultTick, niceStep, useDismissOutside, useElementWidth } from "@/lib/chart-primitives";
import { monotonePath } from "@/lib/dashboard-chart-utils";
import { cn } from "@/lib/cn";

export interface AreaSeries {
  key: string;
  label: string;
  /** Index into the chart-1 to chart-6 role tokens. Defaults to the series' position. */
  tone?: number;
}
export type AreaPoint = { date: number } & Record<string, number>; // date = UTC ms

export interface InteractiveAreaChartProps {
  data: AreaPoint[];
  /** The first series is drawn as an area, the rest as lines over it. They share one scale. */
  series: AreaSeries[];
  height?: number;
  formatValue?: (n: number) => string;
  ariaLabel: string;
  className?: string;
}

const PAD = { t: 12, r: 8, b: 28, l: 40 };
const tipDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const axisDate = tipDate;

/**
 * Lines over time, with an area under the first. Touch, drag or use the arrow keys to read a
 * day's values; the same numbers are in a table for screen readers. Hand-drawn SVG, no chart library.
 */
export function InteractiveAreaChart({ data, series, height = 260, formatValue = defaultFormat, ariaLabel, className }: InteractiveAreaChartProps) {
  const uid = React.useId();
  const [boxRef, width] = useElementWidth<HTMLDivElement>(640);
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const [active, setActive] = React.useState<number | null>(null);
  useDismissOutside(wrapRef, active !== null, React.useCallback(() => setActive(null), []));

  const len = data.length;
  if (!len) return <p className="py-10 text-center text-sm text-muted">No days to show yet.</p>;

  const val = (d: AreaPoint, k: string) => (Number.isFinite(d[k]) ? d[k] : 0);
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => val(d, s.key))));
  const step = niceStep(max / 4);
  const top = step * 4;
  const iw = Math.max(10, width - PAD.l - PAD.r);
  const ih = height - PAD.t - PAD.b;
  const base = PAD.t + ih;
  const X = (i: number) => PAD.l + (len > 1 ? (i / (len - 1)) * iw : iw / 2);
  const Y = (v: number) => base - (v / top) * ih;
  const paths = series.map((s) => data.map((d, i) => [X(i), Y(val(d, s.key))] as [number, number]));
  const toneOf = (i: number) => series[i].tone ?? i;

  const move = (e: React.PointerEvent<SVGRectElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const frac = clamp((e.clientX - box.left) / Math.max(1, box.width), 0, 1);
    setActive(Math.round(frac * (len - 1)));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowRight") setActive((a) => clamp((a ?? -1) + 1, 0, len - 1));
    else if (e.key === "ArrowLeft") setActive((a) => clamp((a ?? len) - 1, 0, len - 1));
    else if (e.key === "Home") setActive(0);
    else if (e.key === "End") setActive(len - 1);
    else if (e.key === "Escape") setActive(null);
    else return;
    e.preventDefault();
  };

  const labelCount = Math.min(len, width < 420 ? 3 : 5);
  const xLabels = [...new Set(Array.from({ length: labelCount }, (_, j) => Math.round((j / Math.max(1, labelCount - 1)) * (len - 1))))];
  const firstLine = monotonePath(paths[0]);
  const area = `${firstLine}L${X(len - 1).toFixed(2)} ${base}L${X(0).toFixed(2)} ${base}Z`;

  return (
    <div ref={boxRef} className={cn("w-full", className)}>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
        {series.map((s, i) => (
          <li key={s.key} className="flex items-center gap-2">
            <span aria-hidden className={cn("h-0.5 w-4 rounded-full bg-current", CHART_TEXT[toneOf(i)])} />
            {s.label}
          </li>
        ))}
      </ul>
      <div ref={wrapRef} className="relative" style={{ height }}>
        <svg
          width={width}
          height={height}
          role="img"
          tabIndex={0}
          aria-label={`${ariaLabel}. Use the left and right arrow keys to read each day.`}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          className="block touch-pan-y select-none overflow-visible rounded-sm outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
        >
          <defs>
            <linearGradient id={`${uid}-fill`} x1="0" y1="0" x2="0" y2="1" className={CHART_TEXT[toneOf(0)]}>
              <stop offset="0" stopColor="currentColor" stopOpacity={0.22} />
              <stop offset="1" stopColor="currentColor" stopOpacity={0} />
            </linearGradient>
          </defs>

          {[0, 1, 2, 3, 4].map((t) => {
            const y = base - (t / 4) * ih;
            return (
              <g key={t}>
                <line x1={PAD.l} x2={width - PAD.r} y1={y} y2={y} className="stroke-line" />
                <text x={PAD.l - 8} y={y} textAnchor="end" dominantBaseline="middle" className="fill-muted text-xs">
                  {defaultTick(t * step)}
                </text>
              </g>
            );
          })}
          {xLabels.map((idx, j) => (
            <text
              key={idx}
              x={X(idx)}
              y={height - 8}
              textAnchor={j === 0 ? "start" : j === xLabels.length - 1 ? "end" : "middle"}
              className="fill-muted text-xs"
            >
              {axisDate.format(data[idx].date)}
            </text>
          ))}

          {len > 1 && <path d={area} fill={`url(#${uid}-fill)`} />}
          {paths.map((p, i) => (
            <path key={series[i].key} d={monotonePath(p)} fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={CHART_STROKE[toneOf(i)]} />
          ))}

          {active !== null && (
            <g pointerEvents="none">
              <line x1={X(active)} x2={X(active)} y1={PAD.t} y2={base} strokeDasharray="3 3" className="stroke-muted" />
              {paths.map((p, i) => (
                <circle key={series[i].key} cx={p[active][0]} cy={p[active][1]} r={4.5} strokeWidth={2} className={cn("stroke-surface", CHART_FILL[toneOf(i)])} />
              ))}
            </g>
          )}

          <rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" onPointerMove={move} onPointerDown={move} onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)} />
        </svg>

        <Tooltip x={active === null ? 0 : X(active)} y={active === null ? 0 : Math.min(...paths.map((p) => p[active][1]))} width={width} height={height} show={active !== null}>
          {active !== null && (
            <>
              <p className="mb-1 font-label text-fg">{tipDate.format(data[active].date)}</p>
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
        {active === null ? "" : `${tipDate.format(data[active].date)}: ${series.map((s) => `${s.label} ${formatValue(val(data[active], s.key))}`).join(", ")}`}
      </p>
      {/* The wrapper does the hiding: a table ignores overflow, so on its own its cells widen the page. */}
      <div className="sr-only">
      <table>
        <caption>{ariaLabel}</caption>
        <thead>
          <tr>
            <th scope="col">Day</th>
            {series.map((s) => (
              <th key={s.key} scope="col">
                {s.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.date}>
              <th scope="row">{tipDate.format(d.date)}</th>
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
