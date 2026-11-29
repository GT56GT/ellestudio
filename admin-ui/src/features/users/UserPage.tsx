import { Suspense, lazy, useId, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Ban } from "lucide-react";
import { useShell } from "@/app/useShell";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Skeleton } from "@/components/ui/skeleton";
import { SplitButton, type SplitButtonOption } from "@/components/ui/split-button";
import { cn } from "@/lib/cn";
import { ago, dateTime, n, shortDay } from "@/lib/format";
import type { UserDetail } from "@/lib/types";
import { useUser } from "./useUsers";

// The charts are only needed once the page has data, so they load after the first paint.
const AreaChart = lazy(() => import("@/components/ui/interactive-area-chart").then((m) => ({ default: m.InteractiveAreaChart })));

const banLengths = [
  { days: 1, label: "1 day" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 0, label: "Until I lift it" },
];

type Dialog = "bonus" | "reset" | "ban" | "unban" | null;
type Told = { notified?: boolean; notify_error?: string };

const told = (out: Told) => (out.notified ? " They were told in Telegram." : out.notify_error ? ` ${out.notify_error}` : "");

const field = "block w-full rounded-sm border border-input bg-surface px-3 text-base text-fg outline-hidden focus-visible:ring-2 focus-visible:ring-brand";

function Notify({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3 text-base text-fg">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 accent-brand outline-hidden focus-visible:ring-2 focus-visible:ring-brand" />
      Tell them in Telegram
    </label>
  );
}

interface DialogProps {
  u: UserDetail;
  onClose: () => void;
  onDone: (message: string) => void;
}

function BonusDialog({ u, onClose, onDone }: DialogProps) {
  const [amount, setAmount] = useState("500");
  const [notify, setNotify] = useState(true);
  const value = Number(amount);
  const valid = Number.isInteger(value) && value >= 1 && value <= 100000;
  const id = useId();
  return (
    <ConfirmAction<{ after: number } & Told>
      title="Give bonus characters"
      summary={
        <>
          User {u.id} has <b>{n(u.bonus)}</b> bonus characters. They're spent once the daily allowance runs out, and never expire.
        </>
      }
      confirmLabel={valid ? `Give ${n(value)} characters` : "Give characters"}
      path={`/api/users/${u.id}/bonus`}
      body={{ amount: value, notify }}
      blocked={valid ? null : "Enter 1 to 100,000"}
      onClose={onClose}
      onDone={(out) => onDone(`Gave ${n(value)} bonus characters; they now have ${n(out.after)}.${told(out)}`)}
    >
      <div className="space-y-1">
        <label htmlFor={id} className="text-sm font-label">
          Characters
        </label>
        <input id={id} className={cn(field, "h-11")} inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, ""))} />
      </div>
      <Notify checked={notify} onChange={setNotify} />
    </ConfirmAction>
  );
}

function ResetDialog({ u, onClose, onDone }: DialogProps) {
  return (
    <ConfirmAction
      title="Reset today's allowance"
      summary={
        <>
          User {u.id} has used <b>{n(u.today_chars)}</b> characters and <b>{Math.round(u.today_secs / 60)} min</b> today. This sets both back to
          zero until midnight UTC. Bonus characters aren't touched.
        </>
      }
      confirmLabel="Reset to zero"
      path={`/api/users/${u.id}/reset-today`}
      onClose={onClose}
      onDone={() => onDone("Today's allowance is back to full.")}
    />
  );
}

function BanDialog({ u, onClose, onDone }: DialogProps) {
  const [days, setDays] = useState(7);
  const length = banLengths.find((b) => b.days === days)?.label ?? "";
  return (
    <ConfirmAction
      title={`Ban user ${u.id}`}
      summary="Ellie will ignore them everywhere: the private chat, groups, guest replies and buttons. They get one short message saying their access is paused. It takes effect within 30 seconds."
      confirmLabel={days ? `Ban for ${length}` : "Ban until I lift it"}
      danger
      path={`/api/users/${u.id}/ban`}
      body={{ days }}
      onClose={onClose}
      onDone={() => onDone(`User ${u.id} is banned ${days ? `for ${length}` : "until you lift it"}.`)}
    >
      <fieldset className="m-0 border-0 p-0">
        <legend className="mb-1 text-sm font-label">How long</legend>
        {banLengths.map((b) => (
          <label key={b.days} className="flex min-h-11 items-center gap-3 text-base text-fg">
            <input type="radio" name="days" checked={days === b.days} onChange={() => setDays(b.days)} className="size-5 accent-brand outline-hidden focus-visible:ring-2 focus-visible:ring-brand" />
            {b.label}
          </label>
        ))}
      </fieldset>
    </ConfirmAction>
  );
}

function UnbanDialog({ u, onClose, onDone }: DialogProps) {
  const [notify, setNotify] = useState(true);
  return (
    <ConfirmAction<Told>
      title={`Lift the ban on user ${u.id}`}
      summary="They can use Ellie again within 30 seconds."
      confirmLabel="Lift ban"
      path={`/api/users/${u.id}/unban`}
      body={{ notify }}
      onClose={onClose}
      onDone={(out) => onDone(`The ban on user ${u.id} is lifted.${told(out)}`)}
    >
      <Notify checked={notify} onChange={setNotify} />
    </ConfirmAction>
  );
}

function Card({ title, className, children }: { title?: string; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={title ? id : undefined} className={cn("min-w-0 rounded-lg border border-line bg-surface p-4 lg:p-6", className)}>
      {title && (
        <h2 id={id} className="mb-4 text-lg font-title text-fg">
          {title}
        </h2>
      )}
      {children}
    </section>
  );
}

// Long names and big numbers wrap inside their cell and keep their full text in a tooltip.
function Fact({ label, value, href }: { label: string; value: string; href?: string }) {
  const phone = useShell() === "mobile";
  return (
    <div className="flex min-w-0 flex-col-reverse justify-end">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-base font-label text-fg" title={value}>
        {href ? (
          <a
            href={href}
            className={cn("text-accent underline-offset-2 outline-hidden hover:underline focus-visible:ring-2 focus-visible:ring-brand", phone ? "inline-flex min-h-11 min-w-11 items-center" : "inline-flex min-h-6 min-w-6 items-center")}
          >
            {value}
          </a>
        ) : (
          value
        )}
      </dd>
    </div>
  );
}

function Activity({ u }: { u: UserDetail }) {
  const points = useMemo(
    () => u.activity.map((a) => ({ date: Date.parse(`${a.day}T00:00:00Z`), readings: a.readings, chars: a.chars })),
    [u.activity],
  );
  const readings = useMemo(() => [{ key: "readings", label: "Readings", tone: 0 }], []);
  const chars = useMemo(() => [{ key: "chars", label: "Characters", tone: 1 }], []);
  return (
    <Card title="Last 30 days" className="col-span-12">
      {points.length === 0 ? (
        <p className="py-6 text-center text-base text-muted">No readings in the last 30 days.</p>
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="min-w-0">
            <h3 className="mb-2 text-base font-label text-muted">Readings per day</h3>
            <Suspense fallback={<Skeleton className="h-56 w-full rounded-lg" />}>
              <AreaChart data={points} series={readings} height={220} ariaLabel={`Readings per day over the last ${points.length} days`} />
            </Suspense>
          </div>
          <div className="min-w-0">
            <h3 className="mb-2 text-base font-label text-muted">Characters read per day</h3>
            <Suspense fallback={<Skeleton className="h-56 w-full rounded-lg" />}>
              <AreaChart data={points} series={chars} height={220} ariaLabel={`Characters read per day over the last ${points.length} days`} />
            </Suspense>
          </div>
        </div>
      )}
    </Card>
  );
}

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="col-span-12 space-y-4 lg:space-y-6">
      <Skeleton className="h-28 w-full rounded-lg" />
      <Skeleton className="h-64 w-full rounded-lg" />
    </div>
  );
}

// adminIds is the signed-in session's `me.admin_ids` from App, so a failed fetch can never un-hide Ban.
export function UserPage({ id, adminIds }: { id: string; adminIds: number[] }) {
  const phone = useShell() === "mobile";
  const notify = useToast();
  const client = useQueryClient();
  const user = useUser(id);
  const [dialog, setDialog] = useState<Dialog>(null);
  const u = user.data;

  const done = (message: string) => {
    setDialog(null);
    void client.invalidateQueries({ queryKey: ["user", id] });
    void client.invalidateQueries({ queryKey: ["users"] });
    notify(message, "success");
  };

  // Admins can't be banned.
  const canBan = !!u && !u.banned && !adminIds.includes(Number(id));
  const options: SplitButtonOption[] = u
    ? [
        { value: "reset", label: "Reset today's allowance", disabled: !u.today_chars && !u.today_secs, onSelect: () => setDialog("reset") },
        ...(canBan ? [{ value: "ban", label: "Ban", danger: true, onSelect: () => setDialog("ban") }] : []),
      ]
    : [];

  const lede = u
    ? `${u.joined ? `Uses the private chat${u.joined_at ? ` since ${shortDay(u.joined_at.slice(0, 10))}` : ""}` : "Only uses Ellie in groups"}. Last active ${ago(u.updated_at)}.`
    : undefined;

  const span = (wide: string) => cn("col-span-12", !phone && wide);

  return (
    <Page title={`User ${id}`} lede={lede} back={{ label: "Users", to: "/users" }}>
      {user.isError && !u ? (
        <div className="col-span-12">
          <Failed message={user.error.message} retry={() => void user.refetch()} />
        </div>
      ) : !u ? (
        <Loading />
      ) : (
        <>
          {user.isError && (
            <div className="col-span-12">
              <Failed message={user.error.message} retry={() => void user.refetch()} />
            </div>
          )}
          {u.banned && (
            <div
              role="status"
              aria-label="Ban"
              className="col-span-12 flex flex-wrap items-center justify-between gap-3 break-words rounded-lg border border-line bg-danger-tint p-4 text-base text-danger-on-tint"
            >
              <p className="min-w-0 flex-1">
                <Ban aria-hidden className="mr-2 inline size-4 align-text-bottom" />
                <b>Banned</b> {u.ban?.until ? `until ${dateTime(u.ban.until)}` : "until an admin lifts it"}.{" "}
                {u.ban?.reason && <span>Reason: {u.ban.reason}</span>}
              </p>
              <button
                type="button"
                onClick={() => setDialog("unban")}
                className="h-11 shrink-0 rounded-sm bg-surface px-4 text-base font-label text-fg outline-hidden focus-visible:ring-2 focus-visible:ring-brand"
              >
                Lift ban
              </button>
            </div>
          )}

          <div className="col-span-12 grid grid-cols-12 gap-4 lg:gap-6">
            <Card title="Actions" className={span("lg:col-span-4 lg:col-start-9 lg:row-start-1")}>
              <SplitButton label="Give bonus characters" onClick={() => setDialog("bonus")} options={options} />
            </Card>
            <Card title="Facts" className={span("lg:col-span-8 lg:col-start-1 lg:row-start-1")}>
              <dl className="grid grid-cols-2 gap-4 lg:grid-cols-3">
                <Fact label="User ID" value={String(u.id)} />
                <Fact label="Last active" value={ago(u.updated_at)} />
                <Fact label="Private chat" value={u.joined ? (u.joined_at ? `Since ${shortDay(u.joined_at.slice(0, 10))}` : "Joined") : "Groups only"} />
                <Fact label="Read today" value={`${n(u.today_chars)} characters`} />
                <Fact label="Transcribed today" value={`${Math.round(u.today_secs / 60)} min`} />
                <Fact label="Readings, all time" value={n(u.readings)} />
                <Fact label="Characters, all time" value={n(u.spoken_chars)} />
                <Fact label="Bonus characters" value={n(u.bonus)} />
                <Fact label="Friends invited" value={n(u.referrals)} />
                <Fact label="Invited by" value={u.referred_by ? String(u.referred_by) : "Nobody"} href={u.referred_by ? `#/users/${u.referred_by}` : undefined} />
                <Fact label="Voice" value={u.voice || "Default"} />
                <Fact label="Language" value={u.language || "Automatic"} />
                <Fact label="Emotion" value={u.emotion || "Automatic"} />
                <Fact label="Voices made" value={n(u.voices)} href={u.voices + u.dicts > 0 ? `#/voices?owner=${u.id}` : undefined} />
                <Fact label="Dictionaries made" value={n(u.dicts)} />
              </dl>
            </Card>
          </div>

          <Activity u={u} />

          {dialog === "bonus" && <BonusDialog u={u} onClose={() => setDialog(null)} onDone={done} />}
          {dialog === "reset" && <ResetDialog u={u} onClose={() => setDialog(null)} onDone={done} />}
          {dialog === "ban" && <BanDialog u={u} onClose={() => setDialog(null)} onDone={done} />}
          {dialog === "unban" && <UnbanDialog u={u} onClose={() => setDialog(null)} onDone={done} />}
        </>
      )}
    </Page>
  );
}
