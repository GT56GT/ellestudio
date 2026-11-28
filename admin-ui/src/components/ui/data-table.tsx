"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  /** What the cell shows. */
  cell: (row: T) => React.ReactNode;
  /** The full text of the cell, for the tooltip when the card cuts it short. Defaults to the cell's own text. */
  title?: (row: T) => string | undefined;
  align?: "left" | "right";
  /** Extra classes for the table cell, such as a width cap with `truncate` for free text. */
  cellClass?: string;
  /** The card's heading on a phone: the whole row links through it. One column only. */
  primary?: boolean;
  /** Label on a phone card. Defaults to the header. */
  mobileLabel?: string;
  /** Leave this column out of the phone card. */
  hideOnMobile?: boolean;
}

export interface DataTableProps<T> {
  rows: T[];
  columns: DataTableColumn<T>[];
  rowKey: (row: T) => string | number;
  /** A readable name for the table, which is also the name of the card list. */
  label: string;
  /** Stacked cards (a phone) instead of a table. The caller decides from the shell, not from the width. */
  stacked?: boolean;
  /** Where a row goes when it is clicked. The primary cell is the keyboard and screen-reader way in. */
  onRowClick?: (row: T) => void;
  /** Extra marks beside the primary cell, such as badges. */
  badges?: (row: T) => React.ReactNode;
  /** Buttons for a row: the last cell of a table row, and a line at the foot of a card. */
  actions?: (row: T) => React.ReactNode;
  className?: string;
}

const align = { left: "text-left", right: "text-right" } as const;

/**
 * A table on wide screens and stacked cards on a phone (spec 6.2). Cards never scroll sideways:
 * every value can shrink and is cut off or wrapped, with its full text in a tooltip.
 */
export function DataTable<T>({ rows, columns, rowKey, label, stacked, onRowClick, badges, actions, className }: DataTableProps<T>) {
  const primary = columns.find((c) => c.primary) ?? columns[0];

  if (stacked) {
    const rest = columns.filter((c) => c !== primary && !c.hideOnMobile);
    return (
      <ul aria-label={label} className={cn("space-y-3", className)}>
        {rows.map((row) => (
          <li key={rowKey(row)} className="relative min-w-0 rounded-lg border border-line bg-surface p-4">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span className="min-w-0 break-all text-base font-label text-fg">{primary.cell(row)}</span>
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
            {actions && <div className="mt-4 flex flex-wrap items-center gap-2">{actions(row)}</div>}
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
              <th key={c.key} scope="col" className={cn("px-4 py-3 font-label text-muted", align[c.align ?? "left"])}>
                {c.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className="px-4 py-3 text-right font-label text-muted">
                <span className="sr-only">Actions</span>
              </th>
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick && (() => onRowClick(row))}
              className={cn("border-b border-line last:border-b-0 transition-colors duration-120", onRowClick && "cursor-pointer hover:bg-page")}
            >
              {columns.map((c) => (
                <td key={c.key} className={cn("px-4 py-3 text-fg", align[c.align ?? "left"], c.cellClass)} title={c.title?.(row)}>
                  {c === primary ? (
                    <span className="inline-flex items-center gap-2 whitespace-nowrap">
                      {c.cell(row)}
                      {badges?.(row)}
                    </span>
                  ) : (
                    c.cell(row)
                  )}
                </td>
              ))}
              {actions && (
                <td className="px-4 py-3 align-middle">
                  <span className="flex justify-end gap-2">{actions(row)}</span>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
