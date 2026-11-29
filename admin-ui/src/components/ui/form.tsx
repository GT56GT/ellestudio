"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/* Form parts, trimmed to what the screens use: a field with its label, hint and error, and a
   text input. Role tokens only; 44 px tall inputs for touch. */

export function FormItem({ className, ...props }: React.ComponentProps<"div">) {
  return <div className={cn("min-w-0 space-y-1", className)} {...props} />;
}

export function FormLabel({ className, ...props }: React.ComponentProps<"label">) {
  return <label className={cn("block text-sm font-label text-fg", className)} {...props} />;
}

export function FormDescription({ className, ...props }: React.ComponentProps<"p">) {
  return <p className={cn("text-sm text-muted", className)} {...props} />;
}

/** An error under a field. Always words, with the danger colour as a second signal. */
export function FormMessage({ className, children, ...props }: React.ComponentProps<"p">) {
  if (!children) return null;
  return (
    <p role="alert" className={cn("text-sm font-label text-danger", className)} {...props}>
      {children}
    </p>
  );
}

export interface InputProps extends React.ComponentProps<"input"> {
  /** Marks the field invalid: a danger border and `aria-invalid`. */
  invalid?: boolean;
}

export function Input({ className, invalid, ...props }: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={cn(
        "block h-11 w-full min-w-0 rounded-sm border bg-surface px-3 text-base text-fg outline-hidden transition-colors duration-200 placeholder:text-muted focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50 motion-reduce:transition-none",
        invalid ? "border-danger" : "border-input",
        className,
      )}
      {...props}
    />
  );
}
