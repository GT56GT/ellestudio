import { motion, useReducedMotion } from "framer-motion";
import { n } from "@/lib/format";
import { cn } from "@/lib/cn";

export const SEGMENTS = 40;

export type Level = "brand" | "warning" | "danger";

// Past 70 % of the cap a segment turns warning, past 90 % danger, like a mixing desk's VU meter.
// `position` is the segment's place in the bar, 1 to 40, so the maths stays in whole numbers.
export function levelAt(position: number): Level {
  const pct = (position * 100) / SEGMENTS;
  return pct > 90 ? "danger" : pct > 70 ? "warning" : "brand";
}

const FILL: Record<Level, string> = { brand: "bg-brand", warning: "bg-warning", danger: "bg-danger" };

// Meter is the studio's daily level meter: 40 segments that fill from the left. The figure and
// the words around it say the same thing, so the colour never carries it alone. The fill
// sweeping in is the page's one entrance moment.
export function Meter({ used, cap, unit }: { used: number; cap: number; unit: string }) {
  const reduce = useReducedMotion();
  const share = cap > 0 ? Math.min(1, used / cap) : 0;
  const lit = Math.round(share * SEGMENTS);
  return (
    <div>
      <div
        role="meter"
        aria-valuemin={0}
        aria-valuemax={cap}
        aria-valuenow={Math.min(used, cap)}
        aria-label={`${n(used)} of ${n(cap)} ${unit} used today`}
        className="flex h-10 gap-0.5"
      >
        {Array.from({ length: SEGMENTS }, (_, i) => {
          const level = levelAt(i + 1);
          return (
            <span key={i} data-segment className="relative flex-1 overflow-hidden rounded-sm bg-line">
              {i < lit && (
                <motion.span
                  data-lit={level}
                  className={cn("absolute inset-0", FILL[level])}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: reduce ? 0 : 0.2, delay: reduce ? 0 : i * 0.012 }}
                />
              )}
            </span>
          );
        })}
      </div>
      <div aria-hidden className="mt-2 flex justify-between text-xs text-muted">
        <span>0</span>
        <span>{n(Math.round(cap / 2))}</span>
        <span>{n(cap)}</span>
      </div>
    </div>
  );
}
