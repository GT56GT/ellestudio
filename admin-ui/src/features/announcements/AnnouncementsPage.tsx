import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Empty, Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { ago, dateTime, n, people } from "@/lib/format";
import type { BroadcastRow } from "@/lib/types";
import { Composer } from "./Composer";
import { ANNOUNCEMENTS_KEY, isOpen, useAnnouncements } from "./useAnnouncements";

const status: Record<BroadcastRow["status"], { label: string; tone: BadgeTone; Icon: LucideIcon }> = {
  queued: { label: "Waiting for Ellie", tone: "neutral", Icon: Clock },
  sending: { label: "Sending", tone: "info", Icon: LoaderCircle },
  done: { label: "Sent", tone: "success", Icon: CircleCheck },
  cancelled: { label: "Cancelled", tone: "danger", Icon: CircleX },
};

// A name for an announcement in a button or a bar: its first line, short.
const clip = (text: string, max = 30) => {
  const line = text.trim().split("\n")[0];
  const chars = [...line];
  return chars.length > max ? `${chars.slice(0, max).join("")}…` : line;
};

// Long enough that three lines won't show all of it.
const isLong = (text: string) => [...text].length > 160 || text.split("\n").length > 3;

const SEGMENTS = 20;

// Progress is a row of segments that fill from the left, like the level meter on Overview. The
// counts beside it say the same thing in words.
function Progress({ b }: { b: BroadcastRow }) {
  const done = Math.min(b.total, b.sent + b.failed);
  const lit = done > 0 ? Math.max(1, Math.round((done / b.total) * SEGMENTS)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={`${clip(b.text)}: ${n(done)} of ${n(b.total)} done`}
      aria-valuemin={0}
      aria-valuemax={b.total}
      aria-valuenow={done}
      className="flex h-2 gap-0.5"
    >
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <span key={i} className={cn("flex-1 rounded-sm transition-colors duration-200 motion-reduce:transition-none", i < lit ? "bg-brand" : "bg-line")} />
      ))}
    </div>
  );
}

function Announcement({ b, phone, onCancel }: { b: BroadcastRow; phone: boolean; onCancel: () => void }) {
  const [full, setFull] = useState(false);
  const s = status[b.status];
  const long = isLong(b.text);
  return (
    <li className={cn("flex min-w-0 gap-3 rounded-lg border border-line bg-surface p-4", phone ? "flex-col" : "items-start")}>
      <div className="min-w-0 flex-1 space-y-2">
        <p data-announcement-text className={cn("whitespace-pre-wrap wrap-anywhere text-base text-fg", long && !full && "line-clamp-3")}>
          {b.text}
        </p>
        {long && (
          <button
            type="button"
            aria-expanded={full}
            onClick={() => setFull(!full)}
            className="inline-flex min-h-11 items-center rounded-sm text-sm font-label text-accent underline outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
          >
            {full ? "Show less" : "Show full text"}
          </button>
        )}
        <p className="wrap-anywhere text-sm text-muted">
          {b.audience === "everyone" ? "Everyone" : "Active in 30 days"}, by admin {b.created_by},{" "}
          <time dateTime={b.created_at} title={dateTime(b.created_at)}>
            {ago(b.created_at)}
          </time>
          .
        </p>
        {b.total > 0 && (
          <p className="wrap-anywhere text-sm tabular-nums text-muted">
            {n(b.sent)} of {n(b.total)} delivered{b.failed ? `, ${n(b.failed)} couldn't be reached` : ""}.
          </p>
        )}
        {b.status === "sending" && b.total > 0 && <Progress b={b} />}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-3">
        <Badge tone={s.tone} icon={<s.Icon aria-hidden className={cn("size-3", b.status === "sending" && "motion-safe:animate-spin")} />}>
          {s.label}
        </Badge>
        {isOpen(b) && (
          <button
            type="button"
            aria-label={`Cancel announcement: ${clip(b.text)}`}
            onClick={onCancel}
            className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-sm border border-input px-3 text-base font-label text-danger outline-hidden hover:bg-danger-tint focus-visible:ring-2 focus-visible:ring-brand"
          >
            Cancel
          </button>
        )}
      </div>
    </li>
  );
}

// The same shapes as the page, so nothing jumps when the data arrives.
function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="col-span-12 space-y-3">
      <Skeleton className="h-72 w-full rounded-lg" />
      <Skeleton className="h-24 w-full rounded-lg" />
    </div>
  );
}

export function AnnouncementsPage() {
  const nav = navItem("/broadcasts");
  const phone = useShell() === "mobile";
  const notify = useToast();
  const client = useQueryClient();
  const query = useAnnouncements();
  const data = query.data;
  const [cancelling, setCancelling] = useState<BroadcastRow | null>(null);

  const refresh = () => void client.invalidateQueries({ queryKey: ANNOUNCEMENTS_KEY });
  const failed = query.isError && (
    <div className="col-span-12">
      <Failed message={query.error.message} retry={() => void query.refetch()} />
    </div>
  );

  return (
    <Page title={nav.label} lede={nav.lede}>
      {query.isError && !data ? (
        failed
      ) : !data ? (
        <Loading />
      ) : (
        <>
          {failed}
          <Composer
            sizes={data.audience}
            blocked={data.broadcasts.some(isOpen)}
            onDismissed={refresh}
            onSent={(recipients) => {
              refresh();
              notify(`Sending to ${people(recipients)}. Progress shows below.`, "success");
            }}
          />
          <section aria-labelledby="sent-title" className="col-span-12 min-w-0 space-y-3">
            <div>
              <h2 id="sent-title" className="text-lg font-title text-fg">
                Sent announcements
              </h2>
              <p className="text-sm text-muted">Ellie sends about 10 a second</p>
            </div>
            {data.broadcasts.length === 0 ? (
              <Empty title="No announcements yet." />
            ) : (
              <ul aria-label="Sent announcements" className="space-y-3">
                {data.broadcasts.map((b) => (
                  <Announcement key={b.id} b={b} phone={phone} onCancel={() => setCancelling(b)} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}

      {cancelling && (
        <ConfirmAction
          title="Cancel announcement"
          summary={`Ellie stops within a few seconds. ${people(cancelling.sent)} already got it.`}
          confirmLabel="Stop sending"
          danger
          path={`/api/broadcasts/${cancelling.id}/cancel`}
          onClose={() => {
            setCancelling(null);
            refresh();
          }}
          onDone={() => {
            setCancelling(null);
            refresh();
            notify("Cancelled. Nobody else will get it.", "success");
          }}
        />
      )}
    </Page>
  );
}
