"use client";

import { cn } from "@/lib/utils";
import { shortUrl, useLink, useLinkStats, type LinkStats as Stats } from "./queries";
import { cardClass, CopyButton, EmptyState, ErrorState, formatDate } from "./ui";

export function LinkStats({ id }: { id: string }) {
  const link = useLink(id);
  const stats = useLinkStats(id, link.data != null);

  if (link.isPending || (link.data && stats.isPending)) return <LinkStatsSkeleton />;

  if (link.isError || stats.isError) {
    return (
      <ErrorState
        message="Couldn't load the stats for this link."
        onRetry={() => {
          void link.refetch();
          if (link.data) void stats.refetch();
        }}
        retrying={link.isFetching || stats.isFetching}
      />
    );
  }

  if (!link.data || !stats.data) {
    return (
      <EmptyState
        title="Link not found"
        body="This link doesn't exist, was deleted, or belongs to another browser session."
      />
    );
  }

  const url = shortUrl(link.data.code);

  return (
    <div className="flex flex-col gap-4">
      <section className={cn(cardClass, "flex items-center gap-3 p-4")}>
        <div className="min-w-0 flex-1">
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="block truncate font-mono text-base font-medium text-zinc-900 hover:underline dark:text-zinc-50"
          >
            {url.replace(/^https?:\/\//, "")}
          </a>
          <p className="truncate text-sm text-zinc-500" title={link.data.url}>
            {link.data.url}
          </p>
        </div>
        <CopyButton value={url} />
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Clicks, last 30 days" value={stats.data.total.toLocaleString()} />
        <Stat label="All-time clicks" value={link.data.click_count.toLocaleString()} />
        <Stat
          label="Last click"
          value={link.data.last_clicked_at ? formatDate(link.data.last_clicked_at) : "Never"}
        />
      </div>

      <DailyChart daily={stats.data.daily} />

      <div className="grid gap-4 sm:grid-cols-2">
        <TopList
          title="Top referrers"
          rows={stats.data.referrers.map((r) => ({
            label: r.referrer === "(direct)" ? "Direct / unknown" : r.referrer,
            clicks: r.clicks,
          }))}
        />
        <TopList
          title="Top countries"
          rows={stats.data.countries.map((c) => ({
            label: c.country === "??" ? "Unknown" : c.country,
            clicks: c.clicks,
          }))}
        />
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className={cn(cardClass, "p-4")}>
      <p className="text-sm text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-zinc-900 dark:text-zinc-50">
        {value}
      </p>
    </div>
  );
}

function formatDay(day: string): string {
  // Days are UTC dates ("2026-12-10"); format in UTC so they don't shift a day.
  return new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });
}

function DailyChart({ daily }: { daily: Stats["daily"] }) {
  const max = Math.max(1, ...daily.map((d) => d.clicks));
  const first = daily[0];
  const last = daily[daily.length - 1];

  return (
    <section className={cn(cardClass, "p-4")}>
      <div className="mb-4 flex items-baseline justify-between">
        <h2 className="text-sm font-medium text-zinc-900 dark:text-zinc-50">Daily clicks</h2>
        <span className="text-xs text-zinc-500">Last 30 days, UTC · max {max}</span>
      </div>
      <div className="flex h-40 items-end gap-[3px]" role="img" aria-label="Daily clicks bar chart">
        {daily.map((d) => (
          <div
            key={d.day}
            className="group relative flex h-full flex-1 items-end"
            title={`${formatDay(d.day)}: ${d.clicks} ${d.clicks === 1 ? "click" : "clicks"}`}
          >
            <div
              className={cn(
                "w-full rounded-t-sm transition-colors",
                d.clicks > 0
                  ? "bg-zinc-900 group-hover:bg-zinc-600 dark:bg-zinc-100 dark:group-hover:bg-zinc-400"
                  : "bg-zinc-200 dark:bg-zinc-800",
              )}
              style={{ height: d.clicks > 0 ? `${(d.clicks / max) * 100}%` : "2px" }}
            />
          </div>
        ))}
      </div>
      {first && last && (
        <div className="mt-2 flex justify-between text-xs text-zinc-500">
          <span>{formatDay(first.day)}</span>
          <span>{formatDay(last.day)}</span>
        </div>
      )}
    </section>
  );
}

function TopList({ title, rows }: { title: string; rows: { label: string; clicks: number }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.clicks));
  return (
    <section className={cn(cardClass, "p-4")}>
      <h2 className="mb-3 text-sm font-medium text-zinc-900 dark:text-zinc-50">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-zinc-500">No clicks in the last 30 days.</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <li key={row.label} className="relative flex items-center justify-between gap-3 px-2 py-1 text-sm">
              <div
                className="absolute inset-y-0 left-0 rounded-md bg-zinc-100 dark:bg-zinc-800"
                style={{ width: `${(row.clicks / max) * 100}%` }}
                aria-hidden
              />
              <span className="relative truncate text-zinc-700 dark:text-zinc-300">{row.label}</span>
              <span className="relative tabular-nums text-zinc-900 dark:text-zinc-50">
                {row.clicks.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function LinkStatsSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading stats" className="flex flex-col gap-4">
      <div className={cn(cardClass, "h-[74px] animate-pulse")} />
      <div className="grid gap-4 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={cn(cardClass, "h-[86px] animate-pulse")} />
        ))}
      </div>
      <div className={cn(cardClass, "h-[238px] animate-pulse")} />
    </div>
  );
}
