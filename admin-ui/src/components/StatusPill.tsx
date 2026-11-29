import { useQuery } from "@tanstack/react-query";
import { CircleHelp, CloudOff, Pause, Radio, WifiOff, type LucideIcon } from "lucide-react";
import { get } from "@/lib/api";
import { ago, until } from "@/lib/format";
import type { BotStatus } from "@/lib/types";
import { DynamicIsland } from "@/components/ui/dynamic-island";
import { cn } from "@/lib/cn";

interface StatusResponse {
  bot: BotStatus | null;
  bot_online: boolean;
}

type Tone = "success" | "warning" | "danger" | "muted";

export interface PillState {
  tone: Tone;
  label: string;
  detail: string;
  icon: LucideIcon;
}

// describe turns the bot's report into one of the five states. Never colour-only: each
// state has its own icon and word.
export function describe(data: StatusResponse, now = Date.now()): PillState {
  const { bot, bot_online } = data;
  if (!bot) return { tone: "muted", label: "No word yet", detail: "The bot hasn't reported yet. Deploy the latest version of the bot.", icon: CircleHelp };
  if (!bot_online) return { tone: "danger", label: "Offline", detail: `Ellie was last seen ${ago(bot.at, now)}.`, icon: WifiOff };
  if (bot.admin_paused) return { tone: "warning", label: "Paused by an admin", detail: "Voice work is paused until an admin resumes it.", icon: Pause };
  if (bot.paused_until && new Date(bot.paused_until).getTime() > now) {
    return { tone: "warning", label: "Paused", detail: `Voice work paused for ${until(bot.paused_until, now)}.`, icon: Pause };
  }
  const since = new Date(bot.started_at).toLocaleString();
  return { tone: "success", label: "Live", detail: `Instance ${bot.instance}${bot.version ? `, version ${bot.version}` : ""}, running since ${since}.`, icon: Radio };
}

const toneClass: Record<Tone, string> = {
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  muted: "text-muted",
};

// StatusPill is the bot's on-air light, in the header of every page. When the panel can't ask
// (the last check failed, whether or not an earlier one worked) it says so instead of showing an
// old answer: never Live on stale data, never Checking forever.
export function StatusPill() {
  const { data, isError, error } = useQuery({
    queryKey: ["status"],
    queryFn: () => get<StatusResponse>("/api/status"),
    refetchInterval: 15_000,
  });
  if (isError) {
    return (
      <DynamicIsland
        label="Can't check"
        detail={<span className="block max-w-64 whitespace-normal">{`The panel couldn't check on Ellie: ${error.message} It tries again every 15 seconds.`}</span>}
        leading={<CloudOff className="size-4 text-muted" aria-hidden />}
      />
    );
  }
  if (!data) return <DynamicIsland label="Checking" leading={<Radio className="size-4 text-muted" aria-hidden />} />;
  const s = describe(data);
  const Icon = s.icon;
  return (
    <DynamicIsland
      label={s.label}
      detail={<span className="block max-w-64 whitespace-normal">{s.detail}</span>}
      leading={<Icon className={cn("size-4", toneClass[s.tone])} aria-hidden />}
    />
  );
}
