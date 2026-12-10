"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { createClient } from "@/utils/supabase/client";

const publicStatsSchema = z.object({
  links_today: z.number().int(),
  clicks_last_hour: z.number().int(),
  countries_7d: z.number().int(),
  top_link_clicks_week: z.number().int(),
});

/** Site-wide aggregates from the `public_stats()` RPC (all UTC). */
export type PublicStats = z.infer<typeof publicStatsSchema>;

export const publicStatsKey = ["public_stats"] as const;

async function fetchPublicStats(): Promise<PublicStats> {
  const supabase = createClient();
  const { data, error } = await supabase.rpc("public_stats");
  if (error) throw error;
  return publicStatsSchema.parse(data);
}

/**
 * Polls every 30 s while the tab is visible (React Query pauses interval
 * refetches in the background). The site_stats feed (LiveProvider /
 * useSiteStats) also invalidates it whenever a link or click lands.
 */
export function usePublicStats() {
  return useQuery({
    queryKey: publicStatsKey,
    queryFn: fetchPublicStats,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}
