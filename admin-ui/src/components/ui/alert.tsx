"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { CircleAlert, CircleCheck, Info, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/cn";

export type AlertTone = "neutral" | "info" | "success" | "warning" | "danger";

// Status colours are tints with their own text colour. Warning always carries an icon
// and words, never colour alone.
const tones: Record<AlertTone, { box: string; Icon: LucideIcon }> = {
  neutral: { box: "border-line bg-surface text-fg", Icon: Info },
  info: { box: "border-line bg-info-tint text-info-on-tint", Icon: Info },
  success: { box: "border-line bg-success-tint text-success-on-tint", Icon: CircleCheck },
  warning: { box: "border-line bg-warning-tint text-warning-on-tint", Icon: TriangleAlert },
  danger: { box: "border-line bg-danger-tint text-danger-on-tint", Icon: CircleAlert },
};

export interface AlertProps extends Omit<React.ComponentProps<"div">, "title"> {
  tone?: AlertTone;
  /** Custom icon, or `false` for none. */
  icon?: React.ReactNode | false;
  dismissible?: boolean;
  /** Fires after the collapse animation finishes. */
  onDismiss?: () => void;
  /** Right-side slot, e.g. a button. */
  action?: React.ReactNode;
}

/** An inline notice. Danger is announced at once (role "alert"); the others politely. */
export function Alert({ tone = "neutral", icon, dismissible, onDismiss, action, className, children, ...props }: AlertProps) {
  const [visible, setVisible] = React.useState(true);
  const reduce = useReducedMotion();
  const t = tones[tone];

  return (
    <AnimatePresence initial={false} onExitComplete={onDismiss}>
      {visible && (
        <motion.div
          key="alert"
          initial={false}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2, ease: [0.32, 0.72, 0, 1] }}
          className="overflow-hidden"
        >
          <div
            role={tone === "danger" ? "alert" : "status"}
            className={cn("flex items-start gap-3 rounded-lg border p-3 text-sm", t.box, className)}
            {...props}
          >
            {icon !== false && <span className="mt-px shrink-0 [&>svg]:size-4">{icon ?? <t.Icon aria-hidden />}</span>}
            <div className="min-w-0 flex-1">{children}</div>
            {action && <div className="-my-1 shrink-0">{action}</div>}
            {dismissible && (
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setVisible(false)}
                className="-m-3 grid size-11 shrink-0 place-items-center rounded-sm outline-hidden transition hover:bg-page/50 focus-visible:ring-2 focus-visible:ring-brand"
              >
                <X aria-hidden className="size-4" />
              </button>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AlertTitle({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("font-label", className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("mt-1", className)} {...props} />;
}
