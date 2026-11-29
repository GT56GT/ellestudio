import { useState } from "react";
import { Ban, Users } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { Page } from "@/components/Page";
import { Empty, Failed } from "@/components/States";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Skeleton } from "@/components/ui/skeleton";
import { SlidePagination } from "@/components/ui/slide-pagination";
import { SpringSelect } from "@/components/ui/spring-select";
import { cn } from "@/lib/cn";
import { ago, n, people } from "@/lib/format";
import type { UserRow } from "@/lib/types";
import { useUsers } from "./useUsers";

const sorts = [
  { value: "recent", label: "Recently active" },
  { value: "readings", label: "Most readings" },
  { value: "bonus", label: "Most bonus characters" },
];

const filters = [
  { value: "", label: "Everyone" },
  { value: "banned", label: "Banned now" },
];

function Badges({ u }: { u: UserRow }) {
  return (
    <>
      {u.banned && (
        <Badge tone="danger" icon={<Ban aria-hidden className="size-3" />}>
          Banned
        </Badge>
      )}
      {!u.joined && <Badge>Groups only</Badge>}
    </>
  );
}

// The same shapes as the list, so nothing jumps when the people arrive.
function Loading({ phone }: { phone: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={cn("space-y-3", !phone && "rounded-lg border border-line bg-surface p-4")}>
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} className={cn("w-full", phone ? "h-28 rounded-lg" : "h-8")} />
      ))}
    </div>
  );
}

export function UsersPage() {
  const nav = navItem("/users");
  const phone = useShell() === "mobile";
  const route = useRoute();
  const q = route.params.get("q") ?? "";
  const sort = route.params.get("sort") ?? "recent";
  const filter = route.params.get("filter") ?? "";
  const pageNo = Number(route.params.get("page") ?? "1") || 1;
  const [draft, setDraft] = useState(q);
  const query = useUsers({ q, sort, filter, page: pageNo });
  const data = query.data;

  // The route is the one source of truth, so a reload or a shared link shows the same list.
  const show = (next: Partial<{ q: string; sort: string; filter: string; page: number }>) => {
    const v = { q, sort, filter, page: 1, ...next };
    const p = new URLSearchParams({ sort: v.sort, page: String(v.page) });
    if (v.q) p.set("q", v.q);
    if (v.filter) p.set("filter", v.filter);
    go(`/users?${p}`);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const columns: DataTableColumn<UserRow>[] = [
    {
      key: "id",
      header: "User ID",
      primary: true,
      cell: (u) => (
        <a
          href={`#/users/${u.id}`}
          title={String(u.id)}
          onClick={(e) => e.stopPropagation()}
          className={cn(
            "break-all text-accent underline-offset-2 outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand",
            phone ? "after:absolute after:inset-0 after:rounded-lg focus-visible:ring-0 focus-visible:after:ring-2 focus-visible:after:ring-brand" : "inline-flex min-h-6 items-center",
          )}
        >
          {u.id}
        </a>
      ),
    },
    {
      key: "voice",
      header: "Voice",
      cellClass: "max-w-64 truncate",
      title: (u) => u.voice || undefined,
      cell: (u) => u.voice || <span className="text-muted">Default</span>,
    },
    { key: "today", header: "Today", align: "right", mobileLabel: "Read today", title: (u) => n(u.today_chars), cell: (u) => n(u.today_chars) },
    { key: "readings", header: "Readings", align: "right", title: (u) => n(u.readings), cell: (u) => n(u.readings) },
    { key: "bonus", header: "Bonus", align: "right", title: (u) => n(u.bonus), cell: (u) => n(u.bonus) },
    { key: "referrals", header: "Invited", align: "right", title: (u) => n(u.referrals), cell: (u) => n(u.referrals) },
    { key: "updated", header: "Last active", mobileLabel: "Last active", cell: (u) => <span className="text-muted">{ago(u.updated_at)}</span> },
  ];

  const empty = q ? `Nobody with ID ${q} has used Ellie.` : filter === "banned" ? "Nobody is banned." : "Nobody has used Ellie yet.";

  return (
    <Page title={nav.label} lede={nav.lede}>
      <div className="col-span-12 flex flex-col gap-3 lg:flex-row lg:items-center">
        <ExpandableSearch
          className="lg:flex-1"
          label="Telegram user ID"
          placeholder="Find by Telegram user ID"
          inputMode="numeric"
          submitLabel="Find"
          value={draft}
          onChange={setDraft}
          onSubmit={() => show({ q: draft.trim() })}
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setDraft("");
              show({ q: "" });
            }}
            className="h-11 shrink-0 rounded-sm px-3 text-base text-accent underline outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
          >
            Show everyone
          </button>
        )}
        <div className="grid gap-3 sm:grid-cols-2 lg:flex">
          <SpringSelect label="Show" options={filters} value={filter} onChange={(v) => show({ filter: v })} />
          <SpringSelect label="Sort by" options={sorts} value={sort} onChange={(v) => show({ sort: v })} />
        </div>
      </div>

      <div className={cn("col-span-12 min-w-0", query.isPlaceholderData && "opacity-60 transition-opacity duration-200 motion-reduce:transition-none")}>
        {query.isError && !data ? (
          <Failed message={query.error.message} retry={() => void query.refetch()} />
        ) : !data ? (
          <Loading phone={phone} />
        ) : data.users.length === 0 ? (
          <Empty title={empty} />
        ) : (
          <>
            {query.isError && (
              <div className="mb-3">
                <Failed message={query.error.message} retry={() => void query.refetch()} />
              </div>
            )}
          <DataTable
            label="People"
            rows={data.users}
            rowKey={(u) => u.id}
            columns={columns}
            stacked={phone}
            badges={(u) => <Badges u={u} />}
            onRowClick={(u) => go(`/users/${u.id}`)}
          />
          </>
        )}
      </div>

      {data && data.users.length > 0 && (
        <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-muted">
            <Users aria-hidden className="size-4" />
            <span>{people(data.total)}</span>
          </p>
          {pages > 1 && <SlidePagination page={pageNo} pageCount={pages} siblings={phone ? 0 : 1} onChange={(p) => show({ page: p })} />}
        </div>
      )}
    </Page>
  );
}
