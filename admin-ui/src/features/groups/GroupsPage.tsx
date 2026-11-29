import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban, Check, MessagesSquare } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Empty, Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { type DataTableColumn } from "@/components/ui/data-table";
import { ExpandableDataRow } from "@/components/ui/expandable-data-row";
import { Skeleton } from "@/components/ui/skeleton";
import { SlidePagination } from "@/components/ui/slide-pagination";
import { cn } from "@/lib/cn";
import { minutes, n, shortDay } from "@/lib/format";
import type { GroupRow } from "@/lib/types";
import { GroupSettingsForm } from "./GroupSettingsForm";
import { useGroups } from "./useGroups";

const name = (g: GroupRow) => g.title || `chat ${g.id}`;

function Status({ g }: { g: GroupRow }) {
  if (g.blocked)
    return (
      <Badge tone="danger" icon={<Ban aria-hidden className="size-3" />}>
        Blocked
      </Badge>
    );
  if (g.status === "member")
    return (
      <Badge tone="success" icon={<Check aria-hidden className="size-3" />}>
        In the group
      </Badge>
    );
  if (g.status === "guest") return <Badge>Guest replies only</Badge>;
  return <Badge>Left</Badge>;
}

// The same shapes as the list, so nothing jumps when the groups arrive.
function Loading({ phone }: { phone: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={cn("space-y-3", !phone && "rounded-lg border border-line bg-surface p-4")}>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className={cn("w-full", phone ? "h-40 rounded-lg" : "h-8")} />
      ))}
    </div>
  );
}

type Open = { kind: "block" | "unblock"; group: GroupRow } | null;

const action =
  "inline-flex h-11 shrink-0 items-center justify-center rounded-sm border px-3 text-base font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

export function GroupsPage() {
  const nav = navItem("/groups");
  const phone = useShell() === "mobile";
  const route = useRoute();
  const notify = useToast();
  const client = useQueryClient();
  const pageNo = Number(route.params.get("page") ?? "1") || 1;
  const query = useGroups(pageNo);
  const data = query.data;
  const [open, setOpen] = useState<Open>(null);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const done = (message: string) => {
    setOpen(null);
    void client.invalidateQueries({ queryKey: ["groups"] });
    notify(message, "success");
  };

  const columns: DataTableColumn<GroupRow>[] = [
    {
      key: "group",
      header: "Group",
      primary: true,
      cellClass: "max-w-64",
      title: (g) => g.title || undefined,
      cell: (g) => (
        <span className="block min-w-0">
          <span className="block wrap-anywhere text-base font-label text-fg" title={g.title || undefined}>
            {g.title || "Untitled chat"}
          </span>
          <span className="block wrap-anywhere text-sm text-muted" title={String(g.id)}>
            {g.id}
          </span>
        </span>
      ),
    },
    { key: "status", header: "Status", hideOnMobile: true, cell: (g) => <Status g={g} /> },
    { key: "chars", header: "Read today", align: "right", title: (g) => n(g.today_chars), cell: (g) => n(g.today_chars) },
    { key: "secs", header: "Transcribed today", align: "right", title: (g) => minutes(g.today_secs), cell: (g) => minutes(g.today_secs) },
    {
      key: "by",
      header: "Added by",
      title: (g) => (g.added_by ? String(g.added_by) : undefined),
      cell: (g) =>
        g.added_by ? (
          <a
            href={`#/users/${g.added_by}`}
            className={cn("text-accent underline-offset-2 outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand", phone ? "inline-flex min-h-11 items-center" : "inline-flex min-h-6 items-center")}
          >
            {g.added_by}
          </a>
        ) : (
          <span className="text-muted">Unknown</span>
        ),
    },
    { key: "first", header: "First seen", cell: (g) => <span className="text-muted">{shortDay(g.created_at.slice(0, 10))}</span> },
  ];

  return (
    <Page title={nav.label} lede={nav.lede}>
      <div className={cn("col-span-12 min-w-0", query.isPlaceholderData && "opacity-60 transition-opacity duration-200 motion-reduce:transition-none")}>
        {query.isError && !data ? (
          <Failed message={query.error.message} retry={() => void query.refetch()} />
        ) : !data ? (
          <Loading phone={phone} />
        ) : data.groups.length === 0 ? (
          <Empty title="Ellie hasn't been added to any group yet." />
        ) : (
          <>
            {query.isError && (
              <div className="mb-3">
                <Failed message={query.error.message} retry={() => void query.refetch()} />
              </div>
            )}
            <ExpandableDataRow
              label="Groups"
              rows={data.groups}
              rowKey={(g) => g.id}
              columns={columns}
              stacked={phone}
              badges={phone ? (g) => <Status g={g} /> : undefined}
              toggleLabel="Settings"
              rowName={name}
              details={(g) => <GroupSettingsForm group={g} name={name(g)} onSaved={done} />}
              actions={(g) =>
                g.blocked ? (
                  <button
                    type="button"
                    aria-label={`Unblock ${name(g)}`}
                    onClick={() => setOpen({ kind: "unblock", group: g })}
                    className={cn(action, "border-input text-fg hover:bg-page")}
                  >
                    Unblock
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={`Block ${name(g)}`}
                    onClick={() => setOpen({ kind: "block", group: g })}
                    className={cn(action, "border-input text-danger hover:bg-danger-tint")}
                  >
                    Block
                  </button>
                )
              }
            />
          </>
        )}
      </div>

      {data && data.groups.length > 0 && (
        <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-muted">
            <MessagesSquare aria-hidden className="size-4" />
            <span>{`${n(data.total)} ${data.total === 1 ? "chat" : "chats"}`}</span>
          </p>
          {pages > 1 && <SlidePagination page={pageNo} pageCount={pages} siblings={phone ? 0 : 1} onChange={(p) => go(`/groups?page=${p}`)} />}
        </div>
      )}

      {open?.kind === "block" && (
        <ConfirmAction<{ left: boolean }>
          title={`Block ${name(open.group)}`}
          summary="Ellie leaves the group now and refuses to be added back until you unblock it. Members can still use Ellie in their private chat."
          confirmLabel="Block group"
          danger
          path={`/api/groups/${open.group.id}/block`}
          onClose={() => setOpen(null)}
          onDone={(out) => done(`${name(open.group)} is blocked${out.left ? " and Ellie has left it" : ""}.`)}
        />
      )}
      {open?.kind === "unblock" && (
        <ConfirmAction
          title={`Unblock ${name(open.group)}`}
          summary="Its admins can add Ellie back. Ellie doesn't rejoin by itself."
          confirmLabel="Unblock group"
          path={`/api/groups/${open.group.id}/unblock`}
          onClose={() => setOpen(null)}
          onDone={() => done(`${name(open.group)} is unblocked.`)}
        />
      )}
    </Page>
  );
}
