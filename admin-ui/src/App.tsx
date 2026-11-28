import { useCallback, useEffect, useState } from "react";
import { ApiError, get, signInWithTelegramApp, signOut, whenSignedOut } from "@/lib/api";
import type { Me } from "@/lib/types";
import { go, useRoute } from "@/app/router";
import { launchData, loadTelegram } from "@/lib/telegram";
import { DesktopShell } from "@/app/DesktopShell";
import { MobileShell } from "@/app/MobileShell";
import { navItem } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { Page } from "@/components/Page";
import { Failed, Loading } from "./components/States";
import { Overview } from "./pages/Overview";
import { Users } from "./pages/Users";
import { UserDetail } from "./pages/UserDetail";
import { Groups } from "./pages/Groups";
import { Voices } from "./pages/Voices";
import { Settings } from "./pages/Settings";
import { Broadcasts } from "./pages/Broadcasts";
import { Audit } from "./pages/Audit";
import { Sessions } from "./pages/Sessions";
import { SignIn } from "./pages/SignIn";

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
          // Telegram's script reads its version and theme from the hash, so
          // let it initialise before the hash is cleared.
          await loadTelegram();
          window.history.replaceState(null, "", `${window.location.pathname}#/`);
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

  if (auth.state === "checking") return <div className="signin"><Loading /></div>;
  if (auth.state === "broken") return <div className="signin"><Failed message={auth.message} retry={() => window.location.reload()} /></div>;
  if (auth.state === "out") return <SignIn botUsername={botUsername} error={route.params.get("error") ?? auth.error} />;

  const userMatch = route.path.match(/^\/users\/(-?\d+)$/);
  const section = navItem(route.path).path;

  const doSignOut = async () => {
    await signOut().catch(() => {});
    signedOut();
  };

  const Shell = shell === "mobile" ? MobileShell : DesktopShell;
  const adminName = auth.me.admin.name || `Admin ${auth.me.admin.id}`;
  const body = userMatch ? (
    <UserDetail id={userMatch[1]} adminIds={auth.me.admin_ids ?? []} />
  ) : section === "/users" ? (
    <Users route={route} />
  ) : section === "/groups" ? (
    <Groups route={route} />
  ) : section === "/voices" ? (
    <Voices route={route} />
  ) : section === "/broadcasts" ? (
    <Broadcasts />
  ) : section === "/settings" ? (
    <Settings />
  ) : section === "/audit" ? (
    <Audit />
  ) : section === "/sessions" ? (
    <Sessions onSignedOut={() => (signedOut(), go("/"))} />
  ) : (
    <Overview />
  );

  // The old pages render inside the new shell until their redesigned screens land. User
  // detail still draws its own header, so it sits outside <Page>.
  const page = navItem(route.path);
  return (
    <Shell adminName={adminName} onSignOut={doSignOut}>
      {userMatch ? (
        <div className="p-4">{body}</div>
      ) : (
        <Page title={page.label} lede={page.lede}>
          <div className="col-span-12">{body}</div>
        </Page>
      )}
    </Shell>
  );
}
