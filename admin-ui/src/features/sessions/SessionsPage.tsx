import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { ConfirmAction } from "@/components/ConfirmAction";
import { Page } from "@/components/Page";
import { Failed } from "@/components/States";
import { useToast } from "@/components/Toast";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/cn";
import { ago, dateTime, device } from "@/lib/format";
import type { Session } from "@/lib/types";
import { SESSIONS_KEY, useSessions } from "./useSessions";

const button = "inline-flex h-11 shrink-0 items-center justify-center rounded-sm border border-input px-4 text-base font-label outline-hidden focus-visible:ring-2 focus-visible:ring-brand disabled:opacity-50";

type Target = { kind: "others" } | { kind: "one"; session: Session };

function Loading() {
  return (
    <div role="status" aria-busy="true" aria-label="Loading" className="space-y-3">
      {Array.from({ length: 3 }, (_, i) => (
        <Skeleton key={i} className="h-24 w-full rounded-lg" />
      ))}
    </div>
  );
}

// onSignedOut runs when the admin ends the session they are using: the panel goes back to sign-in.
export function SessionsPage({ onSignedOut }: { onSignedOut: () => void }) {
  const nav = navItem("/sessions");
  const phone = useShell() === "mobile";
  const notify = useToast();
  const client = useQueryClient();
  const query = useSessions();
  const [target, setTarget] = useState<Target | null>(null);
  const sessions = query.data?.sessions;
  const others = sessions?.filter((s) => !s.current).length ?? 0;

  const reload = () => void client.invalidateQueries({ queryKey: SESSIONS_KEY });

  return (
    <Page title={nav.label} lede={nav.lede}>
      <div className="col-span-12 flex min-w-0 flex-col gap-3">
        {query.isError && sessions && <Failed message={query.error.message} retry={() => void query.refetch()} />}
        {query.isError && !sessions ? (
          <Failed message={query.error.message} retry={() => void query.refetch()} />
        ) : !sessions ? (
          <Loading />
        ) : (
          <section aria-labelledby="devices" className="min-w-0 space-y-4">
            <div className={cn("flex gap-3", phone ? "flex-col" : "items-center justify-between")}>
              <h2 id="devices" className="text-lg font-title text-fg">
                Signed-in devices
              </h2>
              <button
                type="button"
                disabled={others === 0}
                onClick={() => setTarget({ kind: "others" })}
                className={cn(button, "text-danger hover:bg-danger-tint", phone && "w-full")}
              >
                Sign out other devices
              </button>
            </div>
            <ul className="space-y-3">
              {sessions.map((s) => (
                <li
                  key={s.id}
                  className={cn("flex min-w-0 gap-3 rounded-lg border border-line bg-surface p-4", phone ? "flex-col" : "items-center justify-between")}
                >
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-base font-label text-fg">
                      <span className="wrap-anywhere">{device(s.user_agent)}</span>
                      {s.current && <Badge tone="success">This device</Badge>}
                    </p>
                    <p className="wrap-anywhere text-sm text-muted">
                      {`Signed in ${dateTime(s.created_at)}, active ${ago(s.last_seen)}${s.ip ? `, from ${s.ip}` : ""}. Ends ${dateTime(s.expires_at)}.`}
                    </p>
                  </div>
                  <button type="button" onClick={() => setTarget({ kind: "one", session: s })} className={cn(button, "text-fg hover:bg-page", phone && "w-full")}>
                    {s.current ? "Sign out" : "Sign out this device"}
                    <span className="sr-only">{` (${device(s.user_agent)})`}</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <p className="col-span-12 text-sm text-muted">
        Sessions end after 12 hours, or after 2 hours without activity. Removing someone from ADMIN_USER_IDS signs them out everywhere at once.
      </p>

      {target?.kind === "others" && (
        <ConfirmAction<{ revoked: number }>
          title="Sign out other devices"
          summary="This signs every other device out of the panel. This device stays signed in."
          confirmLabel="Sign out other devices"
          path="/api/sessions/revoke-others"
          onClose={() => setTarget(null)}
          onDone={(out) => {
            setTarget(null);
            reload();
            notify(out.revoked === 1 ? "Signed out 1 other device." : `Signed out ${out.revoked ?? "the"} other devices.`, "success");
          }}
        />
      )}
      {target?.kind === "one" && (
        <ConfirmAction<void>
          title={target.session.current ? "Sign out of this device" : "Sign out this device"}
          summary={
            target.session.current
              ? "You will be signed out of the panel here and need to sign in again."
              : `This signs ${device(target.session.user_agent)} out of the panel.`
          }
          confirmLabel={target.session.current ? "Sign out" : "Sign out this device"}
          path={`/api/sessions/${target.session.id}/revoke`}
          onClose={() => setTarget(null)}
          onDone={() => {
            const current = target.session.current;
            setTarget(null);
            if (current) {
              onSignedOut();
              return;
            }
            reload();
            notify("Device signed out.", "success");
          }}
        />
      )}
    </Page>
  );
}
