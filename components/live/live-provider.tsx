"use client";

import type { ReactNode } from "react";
import type { LiveStatus } from "./live-source";
import { useLiveLinks, useLiveLinksState } from "./use-live-links";
import { useSiteStatsFeed, useSiteStatsFeedStatus } from "./use-site-stats";

/**
 * Mounts the page's realtime feeds once (the visitor's links + site_stats), so
 * sections just read React Query caches: useLinks(), useLink(id), useSiteStats(),
 * usePublicStats(), useLinkTrend(id). Feeds are ref-counted, so a section that
 * also calls useLiveLinks()/useSiteStats() shares the same channels.
 */
export function LiveProvider({ children }: { children: ReactNode }) {
  useLiveLinks();
  useSiteStatsFeed();
  return children;
}

export type LiveStatusSummary = {
  /** One honest state for a "Live" pill: site feed, plus the links feed once signed in. */
  status: LiveStatus;
  site: LiveStatus;
  links: LiveStatus;
  /** Null until the visitor has a session (first shorten signs in anonymously). */
  userId: string | null;
};

function combine(a: LiveStatus, b: LiveStatus): LiveStatus {
  if (a === "offline" || b === "offline") return "offline";
  if (a === "connecting" || b === "connecting") return "connecting";
  return "live";
}

/** Read the feeds' connection state. Doesn't mount anything: wrap the page in LiveProvider. */
export function useLiveStatus(): LiveStatusSummary {
  const site = useSiteStatsFeedStatus();
  const { status: links, userId } = useLiveLinksState();
  return {
    status: userId ? combine(site, links) : site,
    site,
    links,
    userId,
  };
}
