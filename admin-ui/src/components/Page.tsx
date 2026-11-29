import { createContext, useContext, useEffect, type ReactNode } from "react";
import { go } from "@/app/router";
import { useShell } from "@/app/useShell";
import { StatusPill } from "@/components/StatusPill";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { isTelegram } from "@/lib/telegram";
import { cn } from "@/lib/cn";

// The phone shell is the one owner of Telegram's BackButton. A page or an open sheet only tells
// it where "back" goes: registering pushes a handler onto a stack and returns the function that
// removes it. The latest registrant wins; the shell's own More sheet outranks all of them.
export const RegisterBack = createContext<(handler: () => void) => () => void>(() => () => {});

export interface PageProps {
  title: string;
  lede?: string;
  actions?: ReactNode;
  /** A detail page's way back: Telegram's BackButton in Telegram, a breadcrumb elsewhere. */
  back?: { label: string; to: string };
  children: ReactNode;
}

// Page is the header and the grid every screen renders into (spec 6.2): 12 columns with 24 px
// gaps on desktop, one column on a phone. Telegram's WebApp API can colour its header but not
// title it, so inside Telegram the page keeps a compact title of its own (text-lg) beside the
// status pill; the lede and the breadcrumb stay out (Telegram's BackButton goes back).
export function Page({ title, lede, actions, back, children }: PageProps) {
  const phone = useShell() === "mobile";
  const inTelegram = isTelegram();
  const registerBack = useContext(RegisterBack);
  const backTo = back?.to;
  useEffect(() => {
    if (!backTo) return;
    return registerBack(() => go(backTo));
  }, [registerBack, backTo]);

  return (
    <div className={cn("mx-auto w-full max-w-content", phone ? "flex flex-col gap-4" : "grid grid-cols-12 gap-6 p-6")}>
      <header className={cn("flex items-start justify-between gap-4", !phone && "col-span-12")}>
        <div className="min-w-0">
          {back && !inTelegram && <Breadcrumb className="-ml-2" items={[{ label: back.label, href: `#${back.to}` }, { label: title }]} />}
          <h1 className={cn("wrap-anywhere font-title text-fg", inTelegram ? "text-lg" : "text-xl")}>{title}</h1>
          {lede && !inTelegram && <p className="text-base text-muted">{lede}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-3">
          {actions}
          <StatusPill />
        </div>
      </header>
      {children}
    </div>
  );
}
