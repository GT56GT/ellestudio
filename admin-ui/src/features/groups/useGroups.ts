import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { GroupRow } from "@/lib/types";

export interface GroupsPageData {
  groups: GroupRow[];
  total: number;
  page: number;
  page_size: number;
}

// One page of groups. The old page stays on screen while the next one loads, so paging doesn't flash.
export function useGroups(page: number) {
  return useQuery({
    queryKey: ["groups", page],
    queryFn: () => get<GroupsPageData>(`/api/groups?page=${page}`),
    placeholderData: keepPreviousData,
  });
}
