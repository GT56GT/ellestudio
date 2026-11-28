"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleAlert, CircleCheck, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { cn } from "@/lib/cn";

export type ActivityTone = "waiting" | "working" | "done" | "failed";

export interface ActivityEvent {
  id: string | number;
  /** What happened to what: long values wrap, with the full text in a tooltip. */
  title: string;
  /** A second line: who asked, and when. */
  description?: string;
  /** Why it failed, or any detail worth its own line. */
  detail?: string;
  tone: ActivityTone;
  /** The status in words; colour and icon only back it up. */
  statusLabel: string;
}

export interface ActivityFeedProps {
  events: ActivityEvent[];
  /** The list's name for screen readers. */
  label: string;
  className?: string;
}

const tones: Record<ActivityTone, { Icon: LucideIcon; badge: BadgeTone }> = {
  waiting: { Icon: Clock, badge: "neutral" },
  working: { Icon: LoaderCircle, badge: "info" },
  done: { Icon: CircleCheck, badge: "success" },
  failed: { Icon: CircleAlert, badge: "danger" },
};

/**
 * A short log of things that happened, newest first. Each entry is a title, a line of detail and a
 * status badge. A new entry fades in over 200 ms (at once with reduced motion). Nothing else moves.
 */
export function ActivityFeed({ events, label, className }: ActivityFeedProps) {
  const reduce = useReducedMotion();
  return (
    <ul aria-label={label} className={cn("space-y-3", className)}>
      <AnimatePresence initial={false}>
        {events.map((ev) => {
          const t = tones[ev.tone];
          return (
            <motion.li
              key={ev.id}
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: reduce ? 0 : 0.2 } }}
              transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
              className="flex min-w-0 items-start gap-3 rounded-lg border border-line bg-surface p-4"
            >
              <t.Icon aria-hidden className={"mt-0.5 size-4 shrink-0 text-muted"} />
              <div className="min-w-0 flex-1">
                <p className="wrap-anywhere text-base font-label text-fg" title={ev.title}>
                  {ev.title}
                </p>
                {ev.description && <p className="wrap-anywhere text-sm text-muted">{ev.description}</p>}
                {ev.detail && <p className="wrap-anywhere text-sm text-danger">{ev.detail}</p>}
              </div>
              <Badge tone={t.badge}>{ev.statusLabel}</Badge>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </ul>
  );
}
