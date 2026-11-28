import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { LogOut, User } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { NAV, activeSection } from "@/app/nav";
import { useShell } from "@/app/useShell";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { CommandMenu, type CommandItem } from "@/components/ui/command-menu";
import { Sidebar, useSidebar } from "@/components/ui/sidebar";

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

function Footer({ adminName, onSignOut }: Pick<ShellProps, "adminName" | "onSignOut">) {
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
        className="flex h-11 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-none transition-colors duration-120 hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
      >
        <LogOut className="size-6 shrink-0 p-0.5" aria-hidden />
        {!collapsed && <span>Sign out</span>}
      </button>
    </>
  );
}

// DesktopShell: sidebar (240 px, or 72 px of icons on a tablet) beside the content, plus the
// ⌘K command menu, which jumps to a page or, for a number, to that user.
export function DesktopShell({ adminName, onSignOut, children }: ShellProps) {
  const route = useRoute();
  const tablet = useShell() === "tablet";
  const [menu, setMenu] = useState(false);
  const close = useCallback(() => setMenu(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMenu((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const items = useMemo<CommandItem[]>(
    () => NAV.map((n) => ({ id: n.path, title: n.label, icon: <n.icon aria-hidden />, onSelect: () => go(n.path) })),
    [],
  );
  const extra = useCallback(
    (q: string): CommandItem[] => (/^-?\d+$/.test(q) ? [{ id: `user-${q}`, title: `Open user ${q}`, icon: <User aria-hidden />, onSelect: () => go(`/users/${q}`) }] : []),
    [],
  );

  return (
    <div className="flex h-dvh bg-page text-fg">
      <Sidebar
        items={NAV.map((n) => ({ id: n.path, label: n.label, icon: <n.icon className="size-5" aria-hidden /> }))}
        activeId={activeSection(route.path)}
        onActiveChange={go}
        collapsed={tablet ? true : undefined}
        header={<Brand />}
        footer={<Footer adminName={adminName} onSignOut={onSignOut} />}
      />
      <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      <CommandMenu isOpen={menu} onClose={close} items={items} extra={extra} />
    </div>
  );
}
