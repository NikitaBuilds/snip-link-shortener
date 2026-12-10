"use client";

import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { createClient } from "@/utils/supabase/client";

export type Link = {
  id: string;
  code: string;
  url: string;
  is_active: boolean;
  expires_at: string | null;
  click_count: number;
  last_clicked_at: string | null;
  created_at: string;
};

export type LinkStats = {
  total: number;
  daily: { day: string; clicks: number }[];
  referrers: { referrer: string; clicks: number }[];
  countries: { country: string; clicks: number }[];
};

/** Only the columns a user may change (see the column grants in the migration). */
export type LinkPatch = Partial<Pick<Link, "url" | "is_active" | "expires_at">>;

const LINK_COLUMNS =
  "id, code, url, is_active, expires_at, click_count, last_clicked_at, created_at";

/**
 * Every per-link key starts with ["links", id], so invalidating `linkKeys.all`
 * (prefix match) also refreshes the single link, its stats and its trend.
 */
export const linkKeys = {
  all: ["links"] as const,
  one: (id: string) => ["links", id] as const,
  stats: (id: string) => ["links", id, "stats"] as const,
  trend: (id: string, days: number) => ["links", id, "trend", days] as const,
  trendAll: (id: string) => ["links", id, "trend"] as const,
};

/**
 * Public short domain, e.g. "snip.to". Inlined at build time (NEXT_PUBLIC_).
 * Unset: links use the current origin (local dev).
 */
const SHORT_DOMAIN = process.env.NEXT_PUBLIC_SHORT_DOMAIN?.trim().replace(/\/+$/, "");

/** The full short link for a code. Browser only when NEXT_PUBLIC_SHORT_DOMAIN is unset. */
export function shortUrl(code: string): string {
  if (SHORT_DOMAIN) {
    const base = /^https?:\/\//.test(SHORT_DOMAIN) ? SHORT_DOMAIN : `https://${SHORT_DOMAIN}`;
    return `${base}/${code}`;
  }
  return `${window.location.origin}/${code}`;
}

export function isExpired(link: Pick<Link, "expires_at">): boolean {
  return link.expires_at !== null && new Date(link.expires_at) <= new Date();
}

/** Without a session the anon role has no access to `links`, so skip the request. */
async function hasSession(supabase: ReturnType<typeof createClient>) {
  const { data } = await supabase.auth.getSession();
  return data.session !== null;
}

export function useLinks() {
  return useQuery({
    queryKey: linkKeys.all,
    queryFn: async (): Promise<Link[]> => {
      const supabase = createClient();
      if (!(await hasSession(supabase))) return [];
      const { data, error } = await supabase
        .from("links")
        .select(LINK_COLUMNS)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as Link[];
    },
  });
}

export function useLink(id: string) {
  return useQuery({
    queryKey: linkKeys.one(id),
    queryFn: async (): Promise<Link | null> => {
      const supabase = createClient();
      if (!(await hasSession(supabase))) return null;
      const { data, error } = await supabase
        .from("links")
        .select(LINK_COLUMNS)
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as Link | null;
    },
  });
}

export function useLinkStats(id: string, enabled: boolean) {
  return useQuery({
    queryKey: linkKeys.stats(id),
    enabled,
    queryFn: async (): Promise<LinkStats> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("link_stats", {
        p_link_id: id,
        p_days: 30,
      });
      if (error) throw error;
      return data as LinkStats;
    },
  });
}

/** Update url / is_active / expires_at with an optimistic update of the list, rolled back on error. */
export function useUpdateLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: LinkPatch }) => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("links")
        .update(patch)
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (data.length === 0) throw new Error("Link not found.");
    },
    onMutate: async ({ id, patch }) => {
      await queryClient.cancelQueries({ queryKey: linkKeys.all, exact: true });
      const previous = queryClient.getQueryData<Link[]>(linkKeys.all);
      queryClient.setQueryData<Link[]>(linkKeys.all, (old) =>
        old?.map((link) => (link.id === id ? { ...link, ...patch } : link)),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(linkKeys.all, context.previous);
      }
      toast.error("Couldn't save the change. Try again.");
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: linkKeys.all }),
  });
}

/** Delete with an optimistic removal from the list, rolled back on error. */
export function useDeleteLink() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const supabase = createClient();
      const { data, error } = await supabase
        .from("links")
        .delete()
        .eq("id", id)
        .select("id");
      if (error) throw error;
      if (data.length === 0) throw new Error("Link not found.");
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: linkKeys.all, exact: true });
      const previous = queryClient.getQueryData<Link[]>(linkKeys.all);
      queryClient.setQueryData<Link[]>(linkKeys.all, (old) =>
        old?.filter((link) => link.id !== id),
      );
      return { previous };
    },
    onError: (_error, _id, context) => {
      if (context?.previous) {
        queryClient.setQueryData(linkKeys.all, context.previous);
      }
      toast.error("Couldn't delete the link. Try again.");
    },
    onSuccess: () => toast.success("Link deleted"),
    onSettled: () => queryClient.invalidateQueries({ queryKey: linkKeys.all }),
  });
}
