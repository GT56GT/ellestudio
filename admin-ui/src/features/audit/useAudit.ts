import { useInfiniteQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { AuditEntry } from "@/lib/types";

export interface AuditPageData {
  entries: AuditEntry[];
  page_size: number;
}

// An action key is lower-case words joined by underscores. The server refuses anything else, so a
// hand-edited link is treated as "all" here instead of showing an error.
export const ACTION_SHAPE = /^[a-z_]{1,64}$/;

// The audit log, newest first, one page at a time. "" is every kind of action. Each kind has its
// own cache entry and nothing from another kind is shown while one loads or fails.
export function useAudit(action: string) {
  return useInfiniteQuery({
    queryKey: ["audit", action],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => {
      const qs = new URLSearchParams();
      if (action) qs.set("action", action);
      if (pageParam) qs.set("before", String(pageParam));
      const q = qs.toString();
      return get<AuditPageData>(`/api/audit${q ? `?${q}` : ""}`);
    },
    // A full page means there may be more; the next one starts after the oldest entry shown.
    getNextPageParam: (last) => (last.entries.length > 0 && last.entries.length >= last.page_size ? last.entries[last.entries.length - 1].id : undefined),
  });
}
