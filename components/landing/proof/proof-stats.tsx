"use client";

import { useRef } from "react";
import { motion, useInView } from "motion/react";
import { usePublicStats } from "@/components/live/use-public-stats";
import { useSiteStats } from "@/components/live/use-site-stats";
import { revealViewport, stagger, staggerChildren } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { BigCounter } from "./big-counter";
import { LiveDot } from "./live-dot";
import { StatColumn } from "./stat-column";
import { useThrottledCount } from "./use-throttled-count";

const plural = (n: number | null, one: string, many: string) => (n === 1 ? one : many);

/**
 * Proof (Paper "Landing v1" › 2 Proof). Every number is real: site_stats totals
 * over realtime, plus the public_stats() aggregates. No fallbacks, no seeds.
 */
export function ProofStats() {
  const site = useSiteStats();
  const pub = usePublicStats();

  const links = useThrottledCount(site.totalLinks);
  const clicks = useThrottledCount(site.totalClicks);
  const today = useThrottledCount(pub.data?.links_today ?? null);
  const busiest = useThrottledCount(pub.data?.top_link_clicks_week ?? null);
  const countries = useThrottledCount(pub.data?.countries_7d ?? null);

  // Loaded nothing and stopped trying (or the row is missing): hide numbers, keep copy.
  const siteFailed = !site.isPending && site.totalLinks === null;
  const pubFailed = pub.isError && !pub.data;

  const counterRef = useRef<HTMLDivElement>(null);
  const inView = useInView(counterRef, revealViewport);

  const showCountries = (countries.value ?? 0) > 0;

  return (
    <div className="flex w-full flex-col items-center gap-16 md:gap-24" aria-busy={site.isPending}>
      <div ref={counterRef} className="flex flex-col items-center gap-12 text-center md:gap-16">
        <BigCounter
          count={links}
          failed={siteFailed}
          inView={inView}
          className="font-display text-[clamp(64px,15vw,168px)] font-light tracking-[-0.045em] text-navy"
        />
        <p className="flex items-center gap-2.5 font-sans text-lg/[22px] text-slate">
          <LiveDot status={site.status} pulseKey={links.tick + clicks.tick} />
          <span>
            {plural(links.value, "link", "links")} made short,{" "}
            <em className="font-display text-xl/6 text-navy italic">and counting.</em>
          </span>
        </p>
      </div>

      <motion.div
        className={cn(
          "grid w-full gap-10 border-t border-hairline pt-10 md:gap-16",
          showCountries ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-3",
        )}
        variants={staggerChildren(stagger.text)}
        initial="hidden"
        whileInView="show"
        viewport={revealViewport}
      >
        <StatColumn
          value={clicks.value}
          failed={siteFailed}
          label={`${plural(clicks.value, "click", "clicks")} sent on ${plural(clicks.value, "its", "their")} way`}
          meta={clicks.value === 0 ? "Share a link and this moves." : "All time, every one counted"}
        />
        <StatColumn
          value={today.value}
          failed={pubFailed}
          label={`${plural(today.value, "link", "links")} made short today`}
          meta={today.value === 0 ? "Yours could be the first." : "Since midnight UTC"}
        />
        <StatColumn
          value={busiest.value}
          failed={pubFailed}
          label={`${plural(busiest.value, "click", "clicks")} on a single link`}
          meta={busiest.value === 0 ? "A quiet week so far." : "Our busiest link, last 7 days"}
        />
        {showCountries ? (
          <StatColumn
            value={countries.value}
            failed={pubFailed}
            label={`${plural(countries.value, "country", "countries")} clicking through`}
            meta="Last 7 days"
          />
        ) : null}
      </motion.div>
    </div>
  );
}
