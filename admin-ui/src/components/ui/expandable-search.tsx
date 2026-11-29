"use client";

import * as React from "react";
import { Search, X } from "lucide-react";
import { cn } from "@/lib/cn";

export interface ExpandableSearchProps {
  /** The field's name, also its accessible label. */
  label: string;
  placeholder?: string;
  value: string;
  onChange: (value: string) => void;
  /** Enter or the submit button. */
  onSubmit: () => void;
  /** The submit button says what it does: "Find". */
  submitLabel: string;
  inputMode?: React.HTMLAttributes<HTMLInputElement>["inputMode"];
  className?: string;
}

/**
 * A search field that widens when you focus it (200 ms, none with reduced motion), with a clear
 * button and an explicit submit button, so a search never runs half-typed.
 */
export function ExpandableSearch({ label, placeholder, value, onChange, onSubmit, submitLabel, inputMode, className }: ExpandableSearchProps) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <form
      role="search"
      className={cn("flex min-w-0 items-center gap-2", className)}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label
        className={cn(
          "flex h-11 min-w-0 flex-1 items-center gap-2 rounded-sm border border-input bg-surface px-3",
          "transition-[max-width] duration-200 motion-reduce:transition-none lg:max-w-64 lg:focus-within:max-w-96",
          "focus-within:ring-2 focus-within:ring-brand",
        )}
      >
        <span className="sr-only">{label}</span>
        <Search aria-hidden className="size-4 shrink-0 text-muted" />
        <input
          ref={ref}
          type="search"
          inputMode={inputMode}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="h-full min-w-0 flex-1 appearance-none bg-transparent text-base text-fg outline-hidden placeholder:text-muted"
        />
        {value && (
          <button
            type="button"
            aria-label="Clear"
            onClick={() => {
              onChange("");
              ref.current?.focus();
            }}
            className="grid size-8 shrink-0 place-items-center rounded-full text-muted outline-hidden hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
          >
            <X aria-hidden className="size-4" />
          </button>
        )}
      </label>
      <button
        type="submit"
        className="h-11 shrink-0 rounded-sm bg-action px-4 text-base font-label text-on-action outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
      >
        {submitLabel}
      </button>
    </form>
  );
}
