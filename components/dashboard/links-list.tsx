"use client";

import { cn } from "@/lib/utils";
import { useLiveLinks } from "@/components/live/use-live-links";
import { LinkRow } from "./link-row";
import { useLinks } from "./queries";
import { cardClass, EmptyState, ErrorState } from "./ui";

export function LinksList() {
  // Realtime: click counts, new and deleted links land in the ["links"] cache below.
  useLiveLinks();
  const { data: links, isPending, isError, refetch, isFetching } = useLinks();

  if (isPending) return <LinksListSkeleton />;

  if (isError) {
    return (
      <ErrorState
        message="Couldn't load your links."
        onRetry={() => refetch()}
        retrying={isFetching}
      />
    );
  }

  if (links.length === 0) {
    return (
      <EmptyState
        title="No links yet"
        body="Shorten your first link and it will show up here, with its clicks."
      />
    );
  }

  return (
    <ul className={cn(cardClass, "divide-y divide-zinc-200 dark:divide-zinc-800")}>
      {links.map((link) => (
        <LinkRow key={link.id} link={link} />
      ))}
    </ul>
  );
}

export function LinksListSkeleton() {
  return (
    <ul
      aria-busy="true"
      aria-label="Loading links"
      className={cn(cardClass, "divide-y divide-zinc-200 dark:divide-zinc-800")}
    >
      {[0, 1, 2].map((i) => (
        <li key={i} className="flex flex-col gap-3 p-4">
          <div className="h-5 w-48 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
          <div className="h-4 w-72 max-w-full animate-pulse rounded bg-zinc-100 dark:bg-zinc-800/60" />
          <div className="h-4 w-40 animate-pulse rounded bg-zinc-100 dark:bg-zinc-800/60" />
        </li>
      ))}
    </ul>
  );
}
