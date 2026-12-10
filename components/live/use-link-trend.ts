"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/utils/supabase/client";
import { linkKeys, type LinkStats } from "@/components/dashboard/queries";

/** Stable reference so React Query only re-runs it when the data changes. */
function toDailyCounts(stats: LinkStats): number[] {
  return stats.daily.map((d) => d.clicks);
}

/**
 * Daily click counts for one link, oldest first, one entry per UTC day
 * (link_stats zero-fills), for sparklines.
 *
 * Its own query rather than useLinkStats: that one is fixed at 30 days and its
 * key has no day count. The key sits under ["links", id], so the live links feed
 * refreshes it when the link's click_count moves (only while it's on screen).
 */
export function useLinkTrend(linkId: string | null | undefined, days = 7) {
  return useQuery({
    queryKey: linkKeys.trend(linkId ?? "", days),
    enabled: Boolean(linkId),
    queryFn: async (): Promise<LinkStats> => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("link_stats", {
        p_link_id: linkId,
        p_days: days,
      });
      if (error) throw error;
      return data as LinkStats;
    },
    select: toDailyCounts,
  });
}
