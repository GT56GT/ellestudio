import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { Overrides, StatusLimits } from "@/lib/types";

export interface SettingsData {
  overrides: Overrides;
  /** The bot's own defaults. Null until it has sent its first heartbeat. */
  defaults: StatusLimits | null;
  /** What the bot is using right now. Null until its first heartbeat. */
  limits: StatusLimits | null;
  bot_online: boolean;
}

export const SETTINGS_KEY = ["settings"] as const;

export function useSettings() {
  return useQuery({
    queryKey: SETTINGS_KEY,
    queryFn: () => get<SettingsData>("/api/settings"),
  });
}
