import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { Session } from "@/lib/types";

export const SESSIONS_KEY = ["sessions"] as const;

export function useSessions() {
  return useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: () => get<{ sessions: Session[] }>("/api/sessions"),
  });
}
