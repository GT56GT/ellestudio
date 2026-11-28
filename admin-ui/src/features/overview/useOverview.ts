import { useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { Overview } from "@/lib/types";

// The studio's day so far, refreshed every 20 seconds while the page is in view.
export function useOverview() {
  return useQuery({
    queryKey: ["overview"],
    queryFn: () => get<Overview>("/api/overview"),
    refetchInterval: 20_000,
  });
}
