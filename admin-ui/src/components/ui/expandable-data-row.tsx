"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/cn";
import type { DataTableColumn } from "@/components/ui/data-table";

export interface ExpandableDataRowProps<T> {
  rows: T[];
  /** The same column shape as DataTable, so a screen can describe its rows once. */
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string | number;
  /** A readable name for the table, which is also the name of the card list. */
  label: string;
  /** Stacked cards (a phone) instead of a table. The caller decides from the shell, not from the width. */
  stacked?: boolean;
  /** Extra marks beside the primary cell, such as badges. */
  badges?: (row: T) => React.ReactNode;
  /** What the toggle says and is called: "Settings". The row's name is added for screen readers. */
  toggleLabel: string;
  /** Names a row for its buttons, so "Settings" becomes "Settings for Book club". */
  rowName: (row: T) => string;
  /** Always-visible buttons beside the toggle. */
  actions?: (row: T) => React.ReactNode;
  /** What opens under the row. It is mounted only while open, so its edits start fresh each time. */
  details: (row: T) => React.ReactNode;
  className?: string;
}

const align = { left: "text-left", right: "text-right" } as const;

/**
 * Rows that open in place to show their own controls: a table on wide screens and stacked cards on
 * a phone (spec 6.2). One row is open at a time. The panel opens in 200 ms (at once with reduced
 * motion). Cards never scroll sideways: every value shrinks and is cut off or wrapped, with its
 * full text in a tooltip.
 */
export function ExpandableDataRow<T>({ rows, columns, rowKey, label, stacked, badges, toggleLabel, rowName, actions, details, className }: ExpandableDataRowProps<T>) {
  const reduce = useReducedMotion();
  const base = React.useId();
  const [open, setOpen] = React.useState<string | number | null>(null);
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const panelId = (row: T) => `${base}-${String(rowKey(row)).replace(/\W/g, "_")}`;

  const toggle = (row: T) => {
    const isOpen = open === rowKey(row);
    return (
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId(row) : undefined}
        aria-label={`${toggleLabel} for ${rowName(row)}`}
        onClick={() => setOpen(isOpen ? null : rowKey(row))}
        className="inline-flex h-11 shrink-0 items-center gap-1 rounded-sm border border-input px-3 text-base font-label text-fg outline-none hover:bg-page focus-visible:ring-2 focus-visible:ring-brand"
      >
        <ChevronRight
          aria-hidden
          className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", isOpen && "rotate-90")}
        />
        {toggleLabel}
      </button>
    );
  };

  const panel = (row: T) => (
    <motion.div
      id={panelId(row)}
      initial={reduce ? false : { height: 0, opacity: 0 }}
      animate={{ height: "auto", opacity: 1 }}
      exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { height: 0, opacity: 0 }}
      transition={{ duration: reduce ? 0 : 0.2, ease: [0.2, 0, 0, 1] }}
      className="overflow-hidden"
    >
      <div className="min-w-0 p-4">{details(row)}</div>
    </motion.div>
  );

  if (stacked) {
    const rest = columns.filter((c) => c !== primary && !c.hideOnMobile);
    return (
      <ul aria-label={label} className={cn("space-y-3", className)}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="min-w-0 rounded-lg border border-line bg-surface">
            <div className="p-4">
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="min-w-0 text-base font-label text-fg">{primary.cell(row)}</span>
                {badges?.(row)}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                {rest.map((c) => (
                  <div key={c.key} className="min-w-0">
                    <dt className="truncate text-xs text-muted">{c.mobileLabel ?? c.header}</dt>
                    <dd className="truncate text-base text-fg" title={c.title?.(row)}>
                      {c.cell(row)}
                    </dd>
                  </div>
                ))}
              </dl>
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {toggle(row)}
                {actions?.(row)}
              </div>
            </div>
            <AnimatePresence initial={false}>{open === rowKey(row) && <div key="panel" className="border-t border-line">{panel(row)}</div>}</AnimatePresence>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className={cn("overflow-x-auto rounded-lg border border-line bg-surface", className)}>
      <table aria-label={label} className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-line">
            {columns.map((c) => (
              <th key={c.key} scope="col" className={cn("whitespace-normal px-3 py-3 font-label text-muted", align[c.align ?? "left"])}>
                {c.header}
              </th>
            ))}
            <th scope="col" className="px-3 py-3 text-right font-label text-muted">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const isOpen = open === rowKey(row);
            return (
              <React.Fragment key={rowKey(row)}>
                <tr className={cn("border-b border-line transition-colors duration-120", !isOpen && "last:border-b-0")}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn("whitespace-normal px-3 py-3 align-middle text-fg", align[c.align ?? "left"], c.cellClass)} title={c.title?.(row)}>
                      {c === primary ? (
                        <span className="flex min-w-0 items-center gap-2">
                          {c.cell(row)}
                          {badges?.(row)}
                        </span>
                      ) : (
                        c.cell(row)
                      )}
                    </td>
                  ))}
                  <td className="px-3 py-3 align-middle">
                    <span className="flex justify-end gap-2">
                      {toggle(row)}
                      {actions?.(row)}
                    </span>
                  </td>
                </tr>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <tr key="panel" className="border-b border-line bg-page last:border-b-0">
                      <td colSpan={columns.length + 1} className="p-0">
                        {panel(row)}
                      </td>
                    </tr>
                  )}
                </AnimatePresence>
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
