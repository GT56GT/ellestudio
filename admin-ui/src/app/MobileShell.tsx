import { useState } from "react";
import { Ellipsis, LogOut } from "lucide-react";
import { go, useRoute } from "@/app/router";
import { NAV, activeSection } from "@/app/nav";
import type { ShellProps } from "@/app/DesktopShell";
import { BackOwner } from "@/components/Page";
import { ThemeSwitch } from "@/components/ThemeSwitch";
import { Sheet, SheetBody, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { SmallFloatingDock } from "@/components/ui/small-floating-dock";
import { cn } from "@/lib/cn";
import { isTelegram, useBackButton } from "@/lib/telegram";

// MobileShell: one column with the safe-area insets, and a floating dock at the bottom
// (Overview, Users, Groups, Voices, More). The same shell serves any window inside Telegram.
export function MobileShell({ onSignOut, children }: ShellProps) {
  const route = useRoute();
  const [more, setMore] = useState(false);
  const section = activeSection(route.path);
  const inDock = NAV.some((n) => n.dock && n.path === section);
  const telegram = isTelegram();

  // An open sheet takes Telegram's BackButton: it closes the sheet.
  useBackButton(more ? () => setMore(false) : null);

  const items = [
    ...NAV.filter((n) => n.dock).map((n) => ({ id: n.path, label: n.label, icon: <n.icon className="size-5" aria-hidden />, action: () => go(n.path) })),
    { id: "more", label: "More", icon: <Ellipsis className="size-5" aria-hidden />, action: () => setMore(true) },
  ];

  return (
    <BackOwner.Provider value={more}>
      <div className="min-h-dvh bg-page px-inset pb-dock pt-inset text-fg">
        <main>{children}</main>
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
                      className={cn("flex h-12 w-full items-center gap-3 rounded-sm px-3 text-base outline-none hover:bg-page focus-visible:ring-2 focus-visible:ring-brand", section === n.path ? "font-label text-accent" : "text-fg")}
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
                  className="flex h-12 w-full items-center gap-3 rounded-sm px-3 text-base text-muted outline-none hover:bg-page hover:text-fg focus-visible:ring-2 focus-visible:ring-brand"
                >
                  <LogOut className="size-5 shrink-0" aria-hidden />
                  Sign out
                </button>
              </div>
            </SheetBody>
          </SheetContent>
        </Sheet>
      </div>
    </BackOwner.Provider>
  );
}
