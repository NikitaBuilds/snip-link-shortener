"use client";

import { useQuery } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import {
  createKeyedThrottle,
  createLiveSource,
  uniqueTopic,
  WAIT_FOR_CHANGES,
  useLiveSnapshot,
  useLiveSource,
  watchWindow,
  type LiveStatus,
} from "./live-source";
import { publicStatsKey } from "./use-public-stats";

export type SiteStats = {
  totalLinks: number;
  totalClicks: number;
  updatedAt: string;
};

type SiteStatsRow = {
  total_links: number | string;
  total_clicks: number | string;
  updated_at: string;
};

export const siteStatsKey = ["site_stats"] as const;

/** bigint columns: numbers over REST and realtime today; coerce in case a string slips through. */
function toSiteStats(row: SiteStatsRow): SiteStats {
  return {
    totalLinks: Number(row.total_links),
    totalClicks: Number(row.total_clicks),
    updatedAt: row.updated_at,
  };
}

async function fetchSiteStats(): Promise<SiteStats | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from("site_stats")
    .select("total_links, total_clicks, updated_at")
    .eq("id", 1)
    .maybeSingle<SiteStatsRow>();
  if (error) throw error;
  return data ? toSiteStats(data) : null;
}

type SiteFeedState = { status: LiveStatus };

const siteSource = createLiveSource<SiteFeedState>({ status: "offline" }, ({ queryClient, set }) => {
  const supabase = createClient();
  // public_stats is an aggregate query: refresh it at most every 2 s however fast clicks arrive.
  const publicThrottle = createKeyedThrottle(2000);
  let channel: RealtimeChannel | null = null;
  let joinedBefore = false;
  const startedAt = Date.now();

  const refetchAll = () => {
    void queryClient.invalidateQueries({ queryKey: siteStatsKey }, { cancelRefetch: false });
    void queryClient.invalidateQueries({ queryKey: publicStatsKey }, { cancelRefetch: false });
  };

  set({ status: "connecting" });
  channel = supabase
    .channel(uniqueTopic("site_stats"), WAIT_FOR_CHANGES)
    .on<SiteStatsRow>(
      "postgres_changes",
      { event: "UPDATE", schema: "public", table: "site_stats", filter: "id=eq.1" },
      (payload) => {
        const next = toSiteStats(payload.new);
        queryClient.setQueryData<SiteStats | null>(siteStatsKey, (old) =>
          // Both totals only ever grow, so an event that isn't ahead of a fresher
          // REST read is stale: keep what we have.
          old && next.totalLinks <= old.totalLinks && next.totalClicks <= old.totalClicks
            ? old
            : next,
        );
        publicThrottle.run("public", () => {
          void queryClient.invalidateQueries({ queryKey: publicStatsKey });
        });
      },
    )
    .subscribe((state) => {
      if (state === "SUBSCRIBED") {
        set({ status: "live" });
        const fetchedAt = queryClient.getQueryState(siteStatsKey)?.dataUpdatedAt ?? 0;
        if (joinedBefore || fetchedAt < startedAt) refetchAll();
        joinedBefore = true;
      } else {
        set({ status: "offline" });
      }
    });

  const unwatch = watchWindow({
    onVisible: refetchAll,
    onOffline: () => set({ status: "offline" }),
  });

  return () => {
    unwatch();
    publicThrottle.clear();
    if (channel) void supabase.removeChannel(channel);
    channel = null;
  };
});

/** Mount the site_stats realtime feed without reading the numbers (LiveProvider uses this). */
export function useSiteStatsFeed(): LiveStatus {
  return useLiveSource(siteSource).status;
}

/** Read the site_stats feed's status without mounting it. */
export function useSiteStatsFeedStatus(): LiveStatus {
  return useLiveSnapshot(siteSource).status;
}

/**
 * Running totals from public.site_stats, pushed live over realtime.
 * `totalLinks` / `totalClicks` are null until the first load (or if the row is missing).
 */
export function useSiteStats() {
  const status = useSiteStatsFeed();
  const query = useQuery({ queryKey: siteStatsKey, queryFn: fetchSiteStats });
  return {
    totalLinks: query.data?.totalLinks ?? null,
    totalClicks: query.data?.totalClicks ?? null,
    status,
    isPending: query.isPending,
    isError: query.isError,
  };
}
