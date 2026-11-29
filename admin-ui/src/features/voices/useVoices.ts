import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { JobRow, VoiceRow } from "@/lib/types";

export interface VoicesPageData {
  items: VoiceRow[];
  total: number;
  page: number;
  page_size: number;
  jobs: JobRow[];
}

export interface VoicesQuery {
  kind: string;
  owner: string;
  page: number;
}

const POLL_MS = 4000;

// Ellie does a deletion within seconds, so while any row or job is waiting or running the list
// is read again every 4 seconds. Otherwise it is left alone.
export const isBusy = (d?: VoicesPageData) =>
  !!d && (d.items.some((v) => v.job_status === "pending" || v.job_status === "running") || d.jobs.some((j) => j.status === "pending" || j.status === "running"));

// One page of voices and dictionaries, plus the recent deletions. The old page stays on screen
// while the next one loads, so paging doesn't flash.
export function useVoices(q: VoicesQuery) {
  const client = useQueryClient();
  const key = ["voices", q] as const;
  const qs = new URLSearchParams({ page: String(q.page) });
  if (q.owner) qs.set("owner", q.owner);
  if (q.kind) qs.set("kind", q.kind);
  return useQuery({
    queryKey: key,
    queryFn: () => get<VoicesPageData>(`/api/voices?${qs}`),
    placeholderData: keepPreviousData,
    // Read from the cache at render, so the interval follows the latest data with no lag.
    refetchInterval: isBusy(client.getQueryData<VoicesPageData>(key)) ? POLL_MS : false,
  });
}
