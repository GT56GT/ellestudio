import { Suspense, lazy, useId, useMemo, type ReactNode } from "react";
import { CircleAlert, CircleHelp, TriangleAlert } from "lucide-react";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { Page } from "@/components/Page";
import { Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { PullToRefresh } from "@/components/ui/pull-to-refresh";
import { Skeleton } from "@/components/ui/skeleton";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/cn";
import { minutes, n, shortDay, until } from "@/lib/format";
import type { BotStatus, Day, Overview } from "@/lib/types";
import { Meter } from "./Meter";
import { useOverview } from "./useOverview";

// The charts are hand-drawn SVG, but they are only needed once the page has data, so they load
// after the first paint and keep the initial bundle small.
const AreaChart = lazy(() => import("@/components/ui/interactive-area-chart").then((m) => ({ default: m.InteractiveAreaChart })));
const BarChart = lazy(() => import("@/components/ui/bar-chart").then((m) => ({ default: m.BarChart })));

const sum = (days: Day[], key: Exclude<keyof Day, "day">) => days.reduce((t, d) => t + d[key], 0);

// A limit of zero means there is none.
function capText(v: number, unit: string, none: string) {
  return v > 0 ? `${n(v)} ${unit}` : none;
}

function Card({ title, note, className, children }: { title: string; note?: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className={cn("min-w-0 rounded-lg border border-line bg-surface p-4 lg:p-6", className)}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="text-lg font-title text-fg">
          {title}
        </h2>
        {note && <span className="text-sm text-muted">{note}</span>}
      </div>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col-reverse">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-xl font-title text-fg">{children}</dd>
    </div>
  );
}

// How full the studio's day is, said in words as well as colour.
function fullness(share: number): { label: string; tone: "warning" | "danger"; Icon: typeof TriangleAlert } | null {
  if (share >= 1) return { label: "Cap reached", tone: "danger", Icon: CircleAlert };
  if (share > 0.9) return { label: "Almost out", tone: "danger", Icon: CircleAlert };
  if (share > 0.7) return { label: "Getting full", tone: "warning", Icon: TriangleAlert };
  return null;
}

function Hero({ data, bot }: { data: Overview; bot: BotStatus | null }) {
  const cap = bot?.limits.studio_chars ?? 0;
  const share = cap > 0 ? data.studio_chars / cap : 0;
  const full = cap > 0 ? fullness(share) : null;
  const caption = cap > 0 ? `of ${n(cap)} characters everyone may use today` : bot ? "characters read today, with no studio-wide cap" : "characters read today";
  const audioCap = bot?.limits.studio_audio_secs ?? 0;
  const groupsCap = bot?.limits.groups_total_chars ?? 0;

  return (
    <Card title="Studio today" className="col-span-12">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <AnimatedNumber value={data.studio_chars} className="text-hero font-title text-fg" />
          <p className="text-base text-muted">{caption}</p>
        </div>
        {cap > 0 && (
          <p className="flex items-center gap-2 text-lg font-label text-fg">
            {full && <full.Icon aria-hidden className={cn("size-5", full.tone === "danger" ? "text-danger" : "text-warning")} />}
            {full && <span>{full.label}</span>}
            <span className="text-muted">{Math.round(Math.min(share, 1) * 100)}% used</span>
          </p>
        )}
      </div>

      {cap > 0 && (
        <div className="mt-6">
          <Meter used={data.studio_chars} cap={cap} unit="characters" />
        </div>
      )}

      {!bot && (
        <div className="mt-6 flex items-start gap-3 rounded-lg bg-page p-4">
          <CircleHelp aria-hidden className="mt-0.5 size-5 shrink-0 text-muted" />
          <div>
            <p className="text-base font-label text-fg">No word from Ellie yet</p>
            <p className="text-sm text-muted">The bot hasn't reported yet. Deploy the latest version of the bot, and its queue and limits will appear here.</p>
          </div>
        </div>
      )}

      <dl className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        <Fact label="Voice jobs running">{bot ? `${bot.running} of ${bot.slots}` : "Unknown"}</Fact>
        <Fact label={`Waiting in line${bot && bot.queue_limit > 0 ? `, up to ${n(bot.queue_limit)}` : ""}`}>{bot ? n(bot.queued) : "Unknown"}</Fact>
        <Fact label="Transcribed today">{`${minutes(data.studio_secs)}${audioCap > 0 ? ` of ${minutes(audioCap)}` : ""}`}</Fact>
        <Fact label="Characters read in groups">{`${n(data.groups_chars)}${groupsCap > 0 ? ` of ${n(groupsCap)}` : ""}`}</Fact>
      </dl>
    </Card>
  );
}

function Notices({ bot }: { bot: BotStatus | null }) {
  if (!bot) return null;
  const breaker = bot.paused_until && new Date(bot.paused_until).getTime() > Date.now();
  if (!breaker && !bot.admin_paused) return null;
  return (
    <div className="col-span-12 space-y-3">
      {breaker && (
        <Alert tone="warning">
          <AlertTitle>{`Paused for ${until(bot.paused_until!)}`}</AlertTitle>
          <AlertDescription>Cartesia kept failing.</AlertDescription>
        </Alert>
      )}
      {bot.admin_paused && (
        <Alert tone="warning">
          <AlertTitle>Paused by an admin</AlertTitle>
          <AlertDescription>Voice work is paused until an admin resumes it.</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

function Figures({ days, weekActive }: { days: Day[]; weekActive: number }) {
  const week = days.slice(-7);
  const before = days.slice(-14, -7);
  const compare = (key: Exclude<keyof Day, "day">) => (before.length === 7 ? sum(before, key) : undefined);
  const trend = (key: Exclude<keyof Day, "day">) => week.map((d) => d[key]);
  const labels = week.map((d) => shortDay(d.day));
  return (
    <div className="col-span-12 grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
      <StatCard label="People used Ellie this week" value={weekActive} trend={trend("active")} trendLabels={labels} period="Active each day" tone={0} />
      <StatCard label="Readings this week" value={sum(week, "readings")} previous={compare("readings")} trend={trend("readings")} trendLabels={labels} period="vs the week before" tone={1} />
      <StatCard label="New people this week" value={sum(week, "new")} previous={compare("new")} trend={trend("new")} trendLabels={labels} period="vs the week before" tone={2} />
      <StatCard label="Times someone hit their daily limit" value={sum(week, "limit_users")} previous={compare("limit_users")} goodWhen="down" trend={trend("limit_users")} trendLabels={labels} period="vs the week before" tone={3} />
    </div>
  );
}

function Trend({ days }: { days: Day[] }) {
  const data = useMemo(() => days.map((d) => ({ date: Date.parse(`${d.day}T00:00:00Z`), readings: d.readings, active: d.active })), [days]);
  const series = useMemo(
    () => [
      { key: "readings", label: "Readings", tone: 0 },
      { key: "active", label: "Active people", tone: 1 },
    ],
    [],
  );
  return (
    <Card title="Last 30 days" note="UTC days" className="col-span-12 lg:col-span-8">
      <Suspense fallback={<Skeleton className="h-72 w-full rounded-lg" />}>
        <AreaChart data={data} series={series} ariaLabel={`Readings and active people over the last ${days.length} days`} />
      </Suspense>
    </Card>
  );
}

function Sources({ data }: { data: Overview }) {
  const week = data.days.slice(-7);
  const fresh = sum(week, "new");
  const groups = sum(week, "from_groups");
  const invites = sum(week, "from_invites");
  const rows = [
    { label: "Saw Ellie in a group", short: "Group", value: groups },
    { label: "Invited by a friend", short: "Invite", value: invites },
    { label: "Found Ellie directly", short: "Direct", value: Math.max(0, fresh - groups - invites) },
  ];
  const chart = rows.map((r) => ({ label: r.short, people: r.value }));
  return (
    <Card title="Where new people came from" note="7 days" className="col-span-12 lg:col-span-4">
      <Suspense fallback={<Skeleton className="h-56 w-full rounded-lg" />}>
        <BarChart data={chart} series={[{ key: "people", label: "New people", tone: 0 }]} height={200} ariaLabel="Where new people came from in the last 7 days" />
      </Suspense>
      <ul className="mt-4 divide-y divide-line text-base">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center justify-between gap-4 py-2">
            <span className="text-muted">{r.label}</span>
            <span className="font-label text-fg">{n(r.value)}</span>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-sm text-muted">
        {`${n(data.users)} people have used Ellie, ${n(data.joined)} of them in the private chat. Ellie is in ${n(data.groups)} ${data.groups === 1 ? "group" : "groups"}.`}
      </p>
    </Card>
  );
}

function Limits({ bot }: { bot: BotStatus | null }) {
  const chars = (v: number) => capText(v, "characters", "no character cap");
  const mins = (secs: number) => capText(secs / 60, "min transcribed", "no transcription cap");
  const l = bot?.limits;
  const rows = l
    ? [
        ["Each person", `${chars(l.user_chars)}, ${mins(l.user_audio_secs)}`],
        ["Each group", chars(l.group_chars)],
        ["All groups together", chars(l.groups_total_chars)],
        ["Everyone together", `${chars(l.studio_chars)}, ${mins(l.studio_audio_secs)}`],
      ]
    : [];
  return (
    <Card title="Daily limits" note="Reset at midnight UTC" className="col-span-12">
      {l ? (
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
          {rows.map(([k, v]) => (
            <div key={k}>
              <dt className="text-sm text-muted">{k}</dt>
              <dd className="text-base font-label text-fg">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-base text-muted">Ellie hasn't reported its limits yet. They appear once the latest bot version is running.</p>
      )}
    </Card>
  );
}

// The same shapes as the page, so nothing jumps when the numbers arrive.
function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="col-span-12 space-y-4 lg:space-y-6">
      <Skeleton className="h-72 w-full rounded-lg" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-36 rounded-lg" />
        ))}
      </div>
      <Skeleton className="h-80 w-full rounded-lg" />
    </div>
  );
}

export function OverviewPage() {
  const nav = navItem("/");
  const phone = useShell() === "mobile";
  const notify = useToast();
  const q = useOverview();
  const data = q.data;

  const refresh = async () => {
    const r = await q.refetch();
    if (r.isError) notify("Couldn't refresh. Showing the last numbers we had.", "error");
  };

  const page = (
    <Page title={nav.label} lede={nav.lede}>
      {data ? (
        <>
          {q.isError && (
            <div className="col-span-12">
              <Failed message={q.error.message} retry={() => void q.refetch()} />
            </div>
          )}
          <Notices bot={data.bot} />
          <Hero data={data} bot={data.bot} />
          <Figures days={data.days} weekActive={data.week_active} />
          <Trend days={data.days} />
          <Sources data={data} />
          <Limits bot={data.bot} />
        </>
      ) : q.isError ? (
        <div className="col-span-12">
          <Failed message={q.error.message} retry={() => void q.refetch()} />
        </div>
      ) : (
        <Loading />
      )}
    </Page>
  );

  return phone ? <PullToRefresh onRefresh={refresh}>{page}</PullToRefresh> : page;
}
