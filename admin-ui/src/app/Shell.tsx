import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Ellipsis, LogOut, User } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { NAV, activeSection } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { RegisterBack } from "@/components/Page";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { CommandMenu, type CommandItem } from "@/components/ui/command-menu";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Sidebar, useSidebar } from "@/components/ui/sidebar";
import { SmallFloatingDock } from "@/components/ui/small-floating-dock";
import { cn } from "@/lib/cn";
import { isTelegram, useBackButton } from "@/lib/telegram";

export interface ShellProps {
  adminName: string;
  onSignOut: () => void;
  children: ReactNode;
}

function Brand() {
  const { collapsed } = useSidebar();
  return (
    <div className="flex items-baseline gap-2 text-lg font-title text-fg">
      {collapsed ? "E" : "Ellie Studio"}
      {!collapsed && <small className="text-sm font-normal text-muted">Admin</small>}
    </div>
  );
}

function SidebarFooter({ adminName, onSignOut }: Pick<ShellProps, "adminName" | "onSignOut">) {
  const { collapsed } = useSidebar();
  return (
    <>
      <div className="flex h-11 items-center gap-3 px-3 text-sm text-muted" title={adminName}>
        <User className="size-6 shrink-0 p-0.5" aria-hidden />
        {!collapsed && <span className="truncate">{adminName}</span>}
      </div>
      <ThemeSwitch compact={collapsed} />
      <button
        type="button"
        onClick={onSignOut}
        aria-label="Sign out"
        className="flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-hidden transition-colors duration-120 hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
      >
        <LogOut className="size-6 shrink-0 p-0.5" aria-hidden />
        {!collapsed && <span>Sign out</span>}
      </button>
    </>
  );
}

// The phone chrome: the floating dock (Overview, Users, Groups, Voices, More) and the More sheet
// with the other pages, the theme switch (browser only) and Sign out.
function PhoneChrome({ more, setMore, onSignOut }: { more: boolean; setMore: (open: boolean) => void; onSignOut: () => void }) {
  const route = useRoute();
  const section = activeSection(route.path);
  const inDock = NAV.some((n) => n.dock && n.path === section);
  const telegram = isTelegram();
  const items = [
    ...NAV.filter((n) => n.dock).map((n) => ({ id: n.path, label: n.label, icon: <n.icon className="size-5" aria-hidden />, action: () => go(n.path) })),
    { id: "more", label: "More", icon: <Ellipsis className="size-5" aria-hidden />, action: () => setMore(true) },
  ];
  return (
    <>
      <SmallFloatingDock items={items} activeId={inDock ? section : "more"} />
      <Sheet open={more} onOpenChange={setMore}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
          </SheetHeader>
          <SheetBody className="pb-inset">
            <ul className="space-y-1">
              {NAV.filter((n) => !n.dock).map((n) => (
                <li key={n.path}>
                  <button
                    type="button"
                    onClick={() => {
                      setMore(false);
                      go(n.path);
                    }}
                    aria-current={section === n.path ? "page" : undefined}
                    className={cn("flex h-12 w-full items-center gap-3 rounded-sm px-3 text-base outline-hidden hover:bg-page focus-visible:ring-2 focus-visible:ring-brand", section === n.path ? "font-label text-accent" : "text-fg")}
                  >
                    <n.icon className="size-5 shrink-0" aria-hidden />
                    {n.label}
                  </button>
                </li>
              ))}
            </ul>
            <div className="mt-2 space-y-1 border-t border-line pt-2">
              {!telegram && <ThemeSwitch />}
              <button
                type="button"
                onClick={onSignOut}
                className="flex h-12 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-hidden hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
              >
                <LogOut className="size-5 shrink-0" aria-hidden />
                Sign out
              </button>
            </div>
          </SheetBody>
        </SheetContent>
      </Sheet>
    </>
  );
}

// Shell is the app chrome around every screen (spec 6.1): a sidebar (240 px, or 72 px of icons on
// a tablet) with the ⌘K command menu on wider windows; one column with safe-area insets, the dock
// and the More sheet on a phone and anywhere inside Telegram.
//
// It is one component on purpose. <main> and the screen inside it stay at the same place in the
// tree whatever the width, and only the chrome around them changes, so rotating a phone or
// resizing a window across 768 px keeps an unsent draft and any open dialog.
export function Shell({ adminName, onSignOut, children }: ShellProps) {
  const route = useRoute();
  const mode = useShell();
  const phone = mode === "mobile";
  const [more, setMore] = useState(false);
  const [menu, setMenu] = useState(false);

  // Each chrome's overlay closes when the chrome goes away, so it doesn't reappear later.
  useEffect(() => {
    if (phone) setMenu(false);
    else setMore(false);
  }, [phone]);

  // The one owner of Telegram's BackButton (Telegram always gets the phone chrome). A stack: pages
  // and open sheets push a handler and the latest wins; the More sheet outranks them all. Decided
  // from state, so it doesn't depend on effect order. The stack is kept at every width, so a page's
  // registration survives a resize; only the phone chrome hands it to Telegram.
  const [backs, setBacks] = useState<{ id: number; fn: () => void }[]>([]);
  const nextId = useRef(0);
  const registerBack = useCallback((fn: () => void) => {
    const id = nextId.current++;
    setBacks((b) => [...b, { id, fn }]);
    return () => setBacks((b) => b.filter((e) => e.id !== id));
  }, []);
  const top = backs.length ? backs[backs.length - 1].fn : null;
  useBackButton(phone ? (more ? () => setMore(false) : top) : null);

  // ⌘K / Ctrl+K: desktop and tablet only.
  useEffect(() => {
    if (phone) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phone]);
  const closeMenu = useCallback(() => setMenu(false), []);
  const commands = useMemo<CommandItem[]>(
    () => NAV.map((n) => ({ id: n.path, title: n.label, icon: <n.icon aria-hidden />, onSelect: () => go(n.path) })),
    [],
  );
  const userCommand = useCallback(
    (q: string): CommandItem[] => (/^-?\d+$/.test(q) ? [{ id: `user-${q}`, title: `Open user ${q}`, icon: <User aria-hidden />, onSelect: () => go(`/users/${q}`) }] : []),
    [],
  );

  // Three fixed slots: the side chrome, <main>, the overlay chrome. Only the first and last change.
  return (
    <RegisterBack.Provider value={registerBack}>
      <div className={phone ? "min-h-dvh bg-page px-inset pb-dock pt-inset text-fg" : "flex h-dvh bg-page text-fg"}>
        {phone ? null : (
          <Sidebar
            items={NAV.map((n) => ({ id: n.path, label: n.label, icon: <n.icon className="size-5" aria-hidden /> }))}
            activeId={activeSection(route.path)}
            onActiveChange={go}
            collapsed={mode === "tablet" ? true : undefined}
            header={<Brand />}
            footer={<SidebarFooter adminName={adminName} onSignOut={onSignOut} />}
          />
        )}
        <main className={phone ? undefined : "min-w-0 flex-1 overflow-y-auto"}>{children}</main>
        {phone ? (
          <PhoneChrome more={more} setMore={setMore} onSignOut={onSignOut} />
        ) : (
          <CommandMenu isOpen={menu} onClose={closeMenu} items={commands} extra={userCommand} />
        )}
      </div>
    </RegisterBack.Provider>
  );
}
