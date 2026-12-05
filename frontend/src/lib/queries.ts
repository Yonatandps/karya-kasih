import { useQuery, type QueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router-dom";
import { apiGet } from "@/lib/api";
import type { Item, OptionItem, OptionKind, TodayOut, User } from "@/lib/types";

export const useMe = () =>
  useQuery({ queryKey: ["me"], queryFn: () => apiGet<User>("/auth/me"), retry: false, staleTime: 60_000 });

export const useOptions = (kind: OptionKind, includeInactive = false) =>
  useQuery({
    queryKey: ["options", kind, includeInactive],
    queryFn: () => apiGet<OptionItem[]>(`/options/${kind}${includeInactive ? "?include_inactive=true" : ""}`),
  });

export const useItems = () => useQuery({ queryKey: ["items"], queryFn: () => apiGet<Item[]>("/items") });

export function useToday(): string {
  const { data } = useQuery({ queryKey: ["today"], queryFn: () => apiGet<TodayOut>("/today"), staleTime: 5 * 60_000 });
  return data?.date ?? new Date().toISOString().slice(0, 10);
}

/** Every query that depends on records or stock — refreshed after any save/edit/delete. */
export function refreshRecords(qc: QueryClient) {
  ["items", "dashboard", "incoming", "outgoing", "donations", "donation-summary", "report"].forEach((k) =>
    qc.invalidateQueries({ queryKey: [k] }),
  );
}

export interface LayoutContext {
  user: User;
}

export const useUser = () => useOutletContext<LayoutContext>().user;
