import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { get } from "@/lib/api";
import type { UserDetail, UserRow } from "@/lib/types";

export interface UsersPageData {
  users: UserRow[];
  total: number;
  page: number;
  page_size: number;
}

export interface UsersQuery {
  q: string;
  sort: string;
  filter: string;
  page: number;
}

// One page of people. The old page stays on screen while the next one loads, so paging doesn't flash.
export function useUsers(query: UsersQuery) {
  const qs = new URLSearchParams({ sort: query.sort, page: String(query.page) });
  if (query.q) qs.set("q", query.q);
  if (query.filter) qs.set("filter", query.filter);
  return useQuery({
    queryKey: ["users", query],
    queryFn: () => get<UsersPageData>(`/api/users?${qs}`),
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: ["user", id],
    queryFn: () => get<UserDetail>(`/api/users/${encodeURIComponent(id)}`),
  });
}
