import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AudioLines } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Empty, Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { ActivityFeed, type ActivityEvent } from "@/components/ui/activity-feed";
import { Badge } from "@/components/ui/badge";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { ExpandableSearch } from "@/components/ui/expandable-search";
import { Skeleton } from "@/components/ui/skeleton";
import { SlidePagination } from "@/components/ui/slide-pagination";
import { SpringSelect } from "@/components/ui/spring-select";
import { cn } from "@/lib/cn";
import { ago, n, shortDay } from "@/lib/format";
import type { JobRow, VoiceRow } from "@/lib/types";
import { useVoices } from "./useVoices";

const kindName = { voice: "Voice", dict: "Dictionary" } as const;

const kinds = [
  { value: "", label: "Voices and dictionaries" },
  { value: "voice", label: "Voices" },
  { value: "dict", label: "Dictionaries" },
];

const jobTone = { pending: "waiting", running: "working", done: "done", failed: "failed" } as const;
const jobWords = { pending: "Waiting for Ellie", running: "Deleting", done: "Deleted", failed: "Failed" } as const;

const label = (v: VoiceRow) => v.name || v.id;

function State({ v }: { v: VoiceRow }) {
  if (v.job_status === "pending" || v.job_status === "running") return <Badge tone="info">Deleting…</Badge>;
  return (
    <Badge tone="danger" title={v.job_error}>
      Delete failed
    </Badge>
  );
}

function event(j: JobRow): ActivityEvent {
  return {
    id: j.id,
    title: j.target,
    description: `${j.kind === "delete_voice" ? "Voice" : "Dictionary"} requested by admin ${j.requested_by}, ${ago(j.created_at)}`,
    detail: j.status === "failed" && j.error ? j.error : undefined,
    tone: jobTone[j.status],
    statusLabel: jobWords[j.status],
  };
}

// The same shapes as the list, so nothing jumps when the voices arrive.
function Loading({ phone }: { phone: boolean }) {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className={cn("space-y-3", !phone && "rounded-lg border border-line bg-surface p-4")}>
      {Array.from({ length: 4 }, (_, i) => (
        <Skeleton key={i} className={cn("w-full", phone ? "h-40 rounded-lg" : "h-8")} />
      ))}
    </div>
  );
}

export function VoicesPage() {
  const nav = navItem("/voices");
  const phone = useShell() === "mobile";
  const route = useRoute();
  const notify = useToast();
  const client = useQueryClient();
  const owner = route.params.get("owner") ?? "";
  const kind = route.params.get("kind") ?? "";
  const pageNo = Number(route.params.get("page") ?? "1") || 1;
  const [draft, setDraft] = useState(owner);
  const [target, setTarget] = useState<VoiceRow | null>(null);
  const query = useVoices({ kind, owner, page: pageNo });
  const data = query.data;

  // The route is the one source of truth, so a reload or a shared link shows the same list.
  const show = (next: Partial<{ owner: string; kind: string; page: number }>) => {
    const v = { owner, kind, page: 1, ...next };
    const p = new URLSearchParams({ page: String(v.page) });
    if (v.owner) p.set("owner", v.owner);
    if (v.kind) p.set("kind", v.kind);
    go(`/voices?${p}`);
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  const columns: DataTableColumn<VoiceRow>[] = [
    {
      key: "name",
      header: "Name",
      primary: true,
      cell: (v) => (
        <span className="block min-w-0 max-w-80 whitespace-normal">
          <span className="block wrap-anywhere text-base font-label text-fg" title={v.name || undefined}>
            {v.name || <span className="text-muted">Name not synced yet</span>}
          </span>
          <span className="block wrap-anywhere text-sm text-muted" title={v.id}>
            {v.id}
          </span>
          {v.job_status === "failed" && v.job_error && <span className="block break-normal wrap-anywhere text-sm text-danger">{v.job_error}</span>}
        </span>
      ),
    },
    { key: "kind", header: "Kind", cell: (v) => kindName[v.kind] },
    {
      key: "owner",
      header: "Made by",
      title: (v) => String(v.owner_id),
      cell: (v) => (
        <a
          href={`#/users/${v.owner_id}`}
          title={String(v.owner_id)}
          className={cn(
            "text-accent underline-offset-2 outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand",
            phone ? "inline-flex min-h-11 items-center" : "inline-flex min-h-6 items-center",
          )}
        >
          {v.owner_id}
        </a>
      ),
    },
    { key: "made", header: "Made", cell: (v) => <span className="text-muted">{shortDay(v.created_at.slice(0, 10))}</span> },
  ];

  const done = (out: { already_requested: boolean; bot_online: boolean }) => {
    setTarget(null);
    void client.invalidateQueries({ queryKey: ["voices"] });
    if (out.already_requested) notify("That deletion was already on its way.", "info");
    else if (out.bot_online) notify("Deleting now. It disappears from the list once Ellie is done.", "success");
    else notify("Queued. Ellie is offline right now, so it will run as soon as Ellie is back.", "info");
  };

  const empty = owner ? `User ${owner} hasn't made any voices or dictionaries.` : "Nobody has made a voice or dictionary yet.";

  return (
    <Page title={nav.label} lede={nav.lede}>
      <div className="col-span-12 flex flex-col gap-3 lg:flex-row lg:items-center">
        <ExpandableSearch
          className="lg:flex-1"
          label="Made by (Telegram user ID)"
          placeholder="Made by (Telegram user ID)"
          inputMode="numeric"
          submitLabel="Find"
          value={draft}
          onChange={setDraft}
          onSubmit={() => show({ owner: draft.trim() })}
        />
        {owner && (
          <button
            type="button"
            onClick={() => {
              setDraft("");
              show({ owner: "" });
            }}
            className="h-11 shrink-0 rounded-sm px-3 text-base text-accent underline outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
          >
            Show everyone's
          </button>
        )}
        <SpringSelect label="Show" options={kinds} value={kind} onChange={(v) => show({ kind: v })} />
      </div>

      <div className={cn("col-span-12 min-w-0", query.isPlaceholderData && "opacity-60 transition-opacity duration-200 motion-reduce:transition-none")}>
        {query.isError && !data ? (
          <Failed message={query.error.message} retry={() => void query.refetch()} />
        ) : !data ? (
          <Loading phone={phone} />
        ) : data.items.length === 0 ? (
          <>
            {query.isError && (
              <div className="mb-3">
                <Failed message={query.error.message} retry={() => void query.refetch()} />
              </div>
            )}
            <Empty title={empty} />
          </>
        ) : (
          <>
            {query.isError && (
              <div className="mb-3">
                <Failed message={query.error.message} retry={() => void query.refetch()} />
              </div>
            )}
            <DataTable
              label="Voices and dictionaries"
              rows={data.items}
              rowKey={(v) => `${v.kind}:${v.id}`}
              columns={columns}
              stacked={phone}
              actions={(v) =>
                v.job_status ? (
                  <State v={v} />
                ) : (
                  <button
                    type="button"
                    aria-label={`Delete ${label(v)}`}
                    onClick={() => setTarget(v)}
                    className="inline-flex h-11 shrink-0 items-center justify-center rounded-sm border border-input px-3 text-base font-label text-danger outline-hidden hover:bg-danger-tint focus-visible:ring-2 focus-visible:ring-brand"
                  >
                    Delete
                  </button>
                )
              }
            />
          </>
        )}
      </div>

      {data && data.items.length > 0 && (
        <div className="col-span-12 flex flex-wrap items-center justify-between gap-3">
          <p className="flex items-center gap-2 text-sm text-muted">
            <AudioLines aria-hidden className="size-4" />
            <span>{`${n(data.total)} made through Ellie`}</span>
          </p>
          {pages > 1 && <SlidePagination page={pageNo} pageCount={pages} siblings={phone ? 0 : 1} onChange={(p) => show({ page: p })} />}
        </div>
      )}

      {data && data.jobs.length > 0 && (
        <section className="col-span-12 min-w-0 space-y-3">
          <div>
            <h2 className="text-lg font-title text-fg">Recent deletions</h2>
            <p className="text-sm text-muted">Ellie does these within a few seconds</p>
          </div>
          <ActivityFeed label="Recent deletions" events={data.jobs.map(event)} />
        </section>
      )}

      {target && (
        <ConfirmAction<{ already_requested: boolean; bot_online: boolean }>
          title={`Delete ${label(target)}`}
          summary={
            <>
              This deletes the {target.kind === "voice" ? "voice" : "dictionary"} from Cartesia for good. Anyone using it goes back to the default. Ellie does it within a few
              seconds.
            </>
          }
          confirmLabel={`Delete ${target.kind === "voice" ? "voice" : "dictionary"}`}
          danger
          path={`/api/voices/${target.kind}/${encodeURIComponent(target.id)}/delete`}
          onClose={() => setTarget(null)}
          onDone={done}
        />
      )}
    </Page>
  );
}
