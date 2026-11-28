import type { ReactNode } from "react";
import { Alert } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";

// The shared loading, error and empty states. `Failed` and `Loading` keep the props the
// legacy pages already use.

export function Failed({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <Alert
      tone="danger"
      action={
        retry && (
          <button
            type="button"
            onClick={retry}
            className="h-11 rounded-sm px-3 text-sm font-label underline outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            Try again
          </button>
        )
      }
    >
      {message}
    </Alert>
  );
}

const WIDTHS = ["w-full", "w-5/6", "w-2/3", "w-1/2"];

export function Loading({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className={`h-5 ${WIDTHS[i % WIDTHS.length]}`} />
      ))}
    </div>
  );
}

// Empty says what is missing and, when there is one, what to do about it.
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-surface px-4 py-8 text-center">
      <p className="text-base font-label text-fg">{title}</p>
      {children && <div className="mt-1 text-sm text-muted">{children}</div>}
    </div>
  );
}
