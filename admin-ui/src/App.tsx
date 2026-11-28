import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { ApiError, get, signInWithTelegramApp, signOut, whenSignedOut } from "@/lib/api";
import type { Me } from "@/lib/types";
import { go, replaceHash, useRoute } from "@/app/router";
import { isTelegram, launchData, loadTelegram } from "@/lib/telegram";
import { DesktopShell } from "@/app/DesktopShell";
import { MobileShell } from "@/app/MobileShell";
import { isKnownPath, navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { Page } from "@/components/Page";
import { Failed, Loading } from "./components/States";
import { Audit } from "./pages/Audit";
import { Sessions } from "./pages/Sessions";
import { NotFound } from "@/components/ui/not-found";
import { AuthFrame, SigningIn } from "@/features/auth/AuthFrame";
import { SignIn } from "@/features/auth/SignIn";
import { OverviewPage } from "@/features/overview/OverviewPage";
import { Skeleton } from "@/components/ui/skeleton";

// Every screen but Overview loads on demand, so the first paint stays small.
const UsersPage = lazy(() => import("@/features/users/UsersPage").then((m) => ({ default: m.UsersPage })));
const UserPage = lazy(() => import("@/features/users/UserPage").then((m) => ({ default: m.UserPage })));
const GroupsPage = lazy(() => import("@/features/groups/GroupsPage").then((m) => ({ default: m.GroupsPage })));
const VoicesPage = lazy(() => import("@/features/voices/VoicesPage").then((m) => ({ default: m.VoicesPage })));
const SettingsPage = lazy(() => import("@/features/settings/SettingsPage").then((m) => ({ default: m.SettingsPage })));
const AnnouncementsPage = lazy(() => import("@/features/announcements/AnnouncementsPage").then((m) => ({ default: m.AnnouncementsPage })));

// The page frame with its title shows at once while a screen's code arrives.
function Pending({ title, lede, back }: { title: string; lede?: string; back?: { label: string; to: string } }) {
  return (
    <Page title={title} lede={lede} back={back}>
      <div role="status" aria-busy="true" aria-label="Loading" className="col-span-12 space-y-3">
        <Skeleton className="h-11 w-full rounded-sm" />
        <Skeleton className="h-64 w-full rounded-lg" />
      </div>
    </Page>
  );
}

// Telegram's script reads its version and theme from the hash, so the hash is cleared only after
// it loads. A script that never loads must not stall sign-in, so the wait is capped.
const TELEGRAM_WAIT_MS = 4000;

function loadTelegramWithin(ms: number): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<null>((resolve) => (timer = setTimeout(() => resolve(null), ms)));
  return Promise.race([loadTelegram(), timeout]).finally(() => clearTimeout(timer));
}

type Auth = { state: "checking" } | { state: "out"; error: string | null } | { state: "in"; me: Me } | { state: "broken"; message: string };

export function App() {
  const route = useRoute();
  const shell = useShell();
  const [auth, setAuth] = useState<Auth>({ state: "checking" });
  const [botUsername, setBotUsername] = useState("");

  const signedOut = useCallback((error: string | null = null) => setAuth({ state: "out", error }), []);
  useEffect(() => whenSignedOut(() => signedOut()), [signedOut]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const launch = launchData();
        if (launch) {
          await loadTelegramWithin(TELEGRAM_WAIT_MS);
          replaceHash("/");
          await signInWithTelegramApp(launch);
        }
        const me = await get<Me>("/api/me");
        if (live) setAuth({ state: "in", me });
      } catch (e) {
        if (!live) return;
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          signedOut(e.status === 403 ? "not-admin" : null);
        } else {
          setAuth({ state: "broken", message: e instanceof Error ? e.message : "The panel couldn't start." });
        }
      }
    })();
    get<{ bot_username: string }>("/api/auth/config")
      .then((c) => live && setBotUsername(c.bot_username))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [signedOut]);

  if (auth.state === "checking") return <AuthFrame>{isTelegram() ? <SigningIn /> : <Loading />}</AuthFrame>;
  if (auth.state === "broken") return <AuthFrame><Failed message={auth.message} retry={() => window.location.reload()} /></AuthFrame>;
  if (auth.state === "out") return <SignIn botUsername={botUsername} error={route.params.get("error") ?? auth.error} />;

  const Shell = shell === "mobile" ? MobileShell : DesktopShell;
  const adminName = auth.me.admin.name || `Admin ${auth.me.admin.id}`;

  const doSignOut = async () => {
    await signOut().catch(() => {});
    signedOut();
  };

  // An unknown route gets the not-found page in place of a screen.
  if (!isKnownPath(route.path)) {
    return (
      <Shell adminName={adminName} onSignOut={doSignOut}>
        <NotFound
          description={`Nothing lives at ${route.path}.`}
          actionLabel="Back to Overview"
          onAction={() => go("/")}
        />
      </Shell>
    );
  }

  const userMatch = route.path.match(/^\/users\/(-?\d+)$/);
  const section = navItem(route.path).path;

  const page = navItem(route.path);
  const body = userMatch ? (
    <Suspense fallback={<Pending title={`User ${userMatch[1]}`} back={{ label: "Users", to: "/users" }} />}>
      <UserPage id={userMatch[1]} adminIds={auth.me.admin_ids ?? []} />
    </Suspense>
  ) : section === "/users" ? (
    <Suspense fallback={<Pending title={page.label} lede={page.lede} />}>
      <UsersPage />
    </Suspense>
  ) : section === "/groups" ? (
    <Suspense fallback={<Pending title={page.label} lede={page.lede} />}>
      <GroupsPage />
    </Suspense>
  ) : section === "/voices" ? (
    <Suspense fallback={<Pending title={page.label} lede={page.lede} />}>
      <VoicesPage />
    </Suspense>
  ) : section === "/broadcasts" ? (
    <Suspense fallback={<Pending title={page.label} lede={page.lede} />}>
      <AnnouncementsPage />
    </Suspense>
  ) : section === "/settings" ? (
    <Suspense fallback={<Pending title={page.label} lede={page.lede} />}>
      <SettingsPage />
    </Suspense>
  ) : section === "/audit" ? (
    <Audit />
  ) : section === "/sessions" ? (
    <Sessions onSignedOut={() => (signedOut(), go("/"))} />
  ) : (
    <OverviewPage />
  );

  // The old pages render inside the new shell until their redesigned screens land. Overview,
  // Users, user detail, Groups, Voices, Announcements and Settings draw their own <Page>, so those sit outside it.
  const ownsPage = userMatch || section === "/" || section === "/users" || section === "/groups" || section === "/voices" || section === "/broadcasts" || section === "/settings";
  return (
    <Shell adminName={adminName} onSignOut={doSignOut}>
      {ownsPage ? (
        body
      ) : (
        <Page title={page.label} lede={page.lede}>
          <div className="col-span-12">{body}</div>
        </Page>
      )}
    </Shell>
  );
}
