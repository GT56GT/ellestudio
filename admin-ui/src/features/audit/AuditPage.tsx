import { useMemo, type ReactNode } from "react";
import { go, useRoute } from "@/app/router";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { Page } from "@/components/Page";
import { Empty, Failed } from "@/components/States";
import { RecoveryLedger, type LedgerEntry } from "@/components/ui/recovery-ledger";
import { Skeleton } from "@/components/ui/skeleton";
import { SpringSelect } from "@/components/ui/spring-select";
import { cn } from "@/lib/cn";
import { dateTime, device } from "@/lib/format";
import type { AuditEntry } from "@/lib/types";
import { ACTIONS, describe } from "./describe";
import { diffLines, hasDiff } from "./diff";
import { ACTION_SHAPE, useAudit } from "./useAudit";

const ALL = "All actions";

// Where the action came from and how to get to who it was about, one line.
function meta(e: AuditEntry, phone: boolean): ReactNode {
  const ua = e.detail?.user_agent;
  const parts = [
    e.target.startsWith("user:") && (
      <a
        key="user"
        href={`#/users/${e.target.slice(5)}`}
        aria-label={`Open user ${e.target.slice(5)}`}
        className={cn("text-accent underline-offset-2 outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand", phone ? "inline-flex min-h-11 items-center" : "inline-flex min-h-6 items-center")}
      >
        Open user
      </a>
    ),
    e.ip && <span key="ip">{`From ${e.ip}`}</span>,
    typeof ua === "string" && ua && <span key="ua">{device(ua)}</span>,
  ].filter(Boolean);
  if (parts.length === 0) return null;
  return <span key="meta" className="flex flex-wrap items-center gap-x-3">{parts}</span>;
}

function toLedger(e: AuditEntry, phone: boolean): LedgerEntry {
  const reason = e.detail?.reason;
  return {
    id: e.id,
    at: e.at,
    when: dateTime(e.at),
    title: describe(e),
    notes: [typeof reason === "string" && reason && `Reason: ${reason}`, meta(e, phone)].filter(Boolean),
    diff: hasDiff(e.detail) ? diffLines(e.detail.before, e.detail.after) : undefined,
  };
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-lg" />
      ))}
    </div>
  );
}

export function AuditPage() {
  const nav = navItem("/audit");
  const phone = useShell() === "mobile";
  const route = useRoute();
  const raw = route.params.get("action") ?? "";
  const action = ACTION_SHAPE.test(raw) ? raw : "";
  const query = useAudit(action);

  // The route is the one source of truth, so a reload or a shared link shows the same list.
  const choose = (next: string) => go(next ? `/audit?${new URLSearchParams({ action: next })}` : "/audit");

  // A kind this build has no name for (a newer server) stays selectable as its own key.
  const options = useMemo(() => {
    const known = [{ value: "", label: ALL }, ...ACTIONS];
    return action && !ACTIONS.some((a) => a.value === action) ? [...known, { value: action, label: action }] : known;
  }, [action]);

  const entries = useMemo(() => query.data?.pages.flatMap((p) => p.entries) ?? [], [query.data]);
  const ledger = useMemo(() => entries.map((e) => toLedger(e, phone)), [entries, phone]);
  const inline = query.isError && query.data && (
    <div className="mb-3">
      <Failed message={query.error.message} retry={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())} />
    </div>
  );

  return (
    <Page title={nav.label} lede={nav.lede}>
      <div className="col-span-12 sm:max-w-80">
        <SpringSelect label="Action" options={options} value={action} onChange={choose} />
      </div>

      <div className="col-span-12 min-w-0">
        {query.isError && !query.data ? (
          <Failed message={query.error.message} retry={() => void query.refetch()} />
        ) : !query.data ? (
          <Loading />
        ) : entries.length === 0 ? (
          <Empty title={action ? `No “${options.find((o) => o.value === action)?.label}” actions yet.` : "No admin actions yet."}>
            {action ? (
              <button
                type="button"
                onClick={() => choose("")}
                className="inline-flex h-11 items-center rounded-sm px-3 text-base text-accent underline outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
              >
                Show all actions
              </button>
            ) : (
              "Sign-ins and changes will show up here."
            )}
          </Empty>
        ) : (
          <>
            {inline}
            <RecoveryLedger label="Admin actions, newest first" entries={ledger} />
            {query.hasNextPage && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled={query.isFetchingNextPage}
                  onClick={() => void query.fetchNextPage()}
                  className="inline-flex h-11 items-center justify-center rounded-sm border border-input px-4 text-base font-label text-fg outline-hidden hover:bg-page focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50"
                >
                  {query.isFetchingNextPage ? "Loading…" : "Show older"}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
