import { createContext, useContext, type ReactNode } from "react";
import { go } from "@/app/router";
import { useShell } from "@/app/useShell";
import { StatusPill } from "@/components/StatusPill";
import { Breadcrumb } from "@/components/ui/breadcrumb";
import { isTelegram, useBackButton } from "@/lib/telegram";
import { cn } from "@/lib/cn";

// A sheet that is open owns Telegram's BackButton; the page's own back waits.
export const BackOwner = createContext(false);

export interface PageProps {
  title: string;
  lede?: string;
  actions?: ReactNode;
  /** A detail page's way back: Telegram's BackButton in Telegram, a breadcrumb elsewhere. */
  back?: { label: string; to: string };
  children: ReactNode;
}

// Page is the header and the grid every screen renders into (spec 6.2): 12 columns with 24 px
// gaps on desktop, one column on a phone. Inside Telegram the title belongs to Telegram's
// header, so only the status pill shows.
export function Page({ title, lede, actions, back, children }: PageProps) {
  const phone = useShell() === "mobile";
  const inTelegram = isTelegram();
  const sheetOpen = useContext(BackOwner);
  useBackButton(back && !sheetOpen ? () => go(back.to) : null);

  return (
    <div className={cn("mx-auto w-full max-w-content", phone ? "flex flex-col gap-4" : "grid grid-cols-12 gap-6 p-6")}>
      <header className={cn("flex items-start justify-between gap-4", !phone && "col-span-12")}>
        <div className="min-w-0">
          {back && !inTelegram && <Breadcrumb className="-ml-2" items={[{ label: back.label, href: `#${back.to}` }, { label: title }]} />}
          <h1 className={cn("text-xl font-title text-fg", inTelegram && "sr-only")}>{title}</h1>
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
