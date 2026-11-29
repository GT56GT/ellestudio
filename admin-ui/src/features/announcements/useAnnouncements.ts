import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { BroadcastRow } from "@/lib/types";

export type Audience = BroadcastRow["audience"];

export interface AnnouncementsData {
  broadcasts: BroadcastRow[];
  /** How many people each audience reaches. */
  audience: Record<Audience, number>;
}

export const ANNOUNCEMENTS_KEY = ["announcements"] as const;

const POLL_MS = 4000;

export const isOpen = (b: BroadcastRow) => b.status === "queued" || b.status === "sending";

// While one is waiting or going out, the list is read again every 4 seconds so the progress
// moves. Once nothing is open it is left alone.
export const busy = (d?: AnnouncementsData) => !!d && d.broadcasts.some(isOpen);

export function useAnnouncements() {
  return useQuery({
    queryKey: ANNOUNCEMENTS_KEY,
    queryFn: () => get<AnnouncementsData>("/api/broadcasts"),
    refetchInterval: (q) => (busy(q.state.data) ? POLL_MS : false),
  });
}
