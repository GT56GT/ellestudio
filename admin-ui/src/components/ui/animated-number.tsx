"use client";

import * as React from "react";
import { motion, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { cn } from "@/lib/cn";

export interface AnimatedNumberProps {
  /** Numeric value to roll to */
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  /** Group thousands: 24,180 */
  useGrouping?: boolean;
  className?: string;
}

// One digit: a column of 0 to 9 that slides to the digit it shows. Reduced motion jumps.
function DigitColumn({ digit }: { digit: string }) {
  const reduce = useReducedMotion();
  const isNumber = /^\d$/.test(digit);
  const numValue = isNumber ? Number(digit) : 0;
  const spring = useSpring(numValue, { stiffness: 170, damping: 22, mass: 0.6 });
  const y = useTransform(spring, (v) => `-${v * 10}%`);

  React.useEffect(() => {
    if (reduce) spring.jump(numValue);
    else spring.set(numValue);
  }, [spring, numValue, reduce]);

  if (!isNumber) return <span className="inline-block">{digit}</span>;
  return (
    <span className="relative inline-block h-[1.15em] w-[0.58em] overflow-hidden text-center leading-[1.15em]">
      <motion.span style={{ y }} className="flex flex-col select-none">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
          <span key={d} className="flex h-[1.15em] items-center justify-center">
            {d}
          </span>
        ))}
      </motion.span>
    </span>
  );
}

function format(val: number, decimals: number, grouping: boolean) {
  const fixed = Math.abs(val).toFixed(decimals);
  const [int, dec] = fixed.split(".");
  const grouped = grouping ? int.replace(/\B(?=(\d{3})+(?!\d))/g, ",") : int;
  return `${val < 0 ? "-" : ""}${grouped}${dec !== undefined ? `.${dec}` : ""}`;
}

/**
 * A figure whose digits roll to a new value. The text is also in the page for screen readers
 * and copy, so what is read is always the final number.
 */
export function AnimatedNumber({ value, decimals = 0, prefix = "", suffix = "", useGrouping = true, className }: AnimatedNumberProps) {
  const text = format(value, decimals, useGrouping);
  return (
    <span className={cn("inline-flex items-baseline tabular-nums", className)}>
      <span className="sr-only">{`${prefix}${text}${suffix}`}</span>
      <span aria-hidden className="inline-flex items-baseline">
        {prefix}
        {text.split("").map((char, i) => (
          <DigitColumn key={`${i}-${/\d/.test(char) ? "d" : char}`} digit={char} />
        ))}
        {suffix}
      </span>
    </span>
  );
}
