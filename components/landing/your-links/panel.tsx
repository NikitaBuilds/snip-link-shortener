"use client";

// Your links: the C3a inset sky panel with the visitor's real links as a glass pile.
// Paper "Landing v1" › 3 Your links. Spec: design/motion-spec.md › Your links.
import { useMemo, useRef } from "react";
import Image from "next/image";
import NextLink from "next/link";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { useLinks } from "@/components/dashboard/queries";
import { useLiveLinksState } from "@/components/live/use-live-links";
import { useShorten } from "@/components/shorten/use-shorten";
import { dur, ease, revealViewport } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { EmptyCard, PileCard } from "./card";
import {
  PILE_HEIGHT,
  PILE_MAX,
  pileQueue,
  prettyDestination,
  relativeTime,
  shortParts,
  useNow,
} from "./pile";

export function YourLinksPanel() {
  const reduce = useReducedMotion() ?? false;
  const { data } = useLinks();
  const { lastLink } = useShorten();
  const { status } = useLiveLinksState();
  const now = useNow();

  const ready = data !== undefined;
  const queue = useMemo(() => pileQueue(data, lastLink), [data, lastLink]);
  // TODO(loop): slots come straight from the queue for now (newest in front, static).
  const pile = queue.slice(0, PILE_MAX);
  const count = Math.max(pile.length, 1);

  const pileRef = useRef<HTMLDivElement>(null);
  const revealed = useInView(pileRef, revealViewport);

  return (
    <motion.div
      className="relative isolate flex flex-col items-center gap-8 overflow-hidden rounded-[32px] px-4 pt-14 pb-10 sm:gap-10 sm:rounded-[40px] sm:px-8 sm:pt-[72px] sm:pb-14 lg:min-h-[852px]"
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      whileInView={{ opacity: 1, scale: 1 }}
      viewport={revealViewport}
      transition={{ duration: reduce ? dur.xs : dur.l, ease: ease.out }}
    >
      {/* TODO(parallax): move this layer at 0.85× scroll (transform only, off when reduced). */}
      <div aria-hidden className="absolute inset-0 -z-10">
        <Image
          src="/sky/links.webp"
          alt=""
          fill
          sizes="(min-width: 640px) calc(100vw - 48px), calc(100vw - 32px)"
          className="object-cover"
        />
      </div>

      <h2
        id="your-links-heading"
        className="text-center font-display text-[36px] leading-[44px] font-light tracking-[-0.03em] text-navy sm:text-[48px] sm:leading-[58px]"
      >
        Your <em className="font-normal">pile</em> of links
      </h2>

      {/* The visual pile. Card faces are aria-hidden; the front card's actions stay reachable. */}
      <div ref={pileRef} className={cn("relative w-full max-w-[840px]", PILE_HEIGHT[count - 1])}>
        <AnimatePresence>
          {ready && pile.length === 0 && <EmptyCard key="empty" revealed={revealed} reduce={reduce} />}
          {pile.map((link, slot) => (
            <PileCard
              key={link.id}
              link={link}
              slot={slot}
              count={pile.length}
              revealed={revealed}
              reduce={reduce}
              now={now}
              live={status === "live"}
            />
          ))}
        </AnimatePresence>
      </div>

      {/* Screen readers get the plain list instead of the pile. */}
      {queue.length > 0 && (
        <ul className="sr-only" aria-label="Your links, newest first">
          {queue.map((link) => {
            const { host, code } = shortParts(link.code);
            return (
              <li key={link.id}>
                {host}
                {code}, goes to {prettyDestination(link.url)}. {link.click_count}{" "}
                {link.click_count === 1 ? "click" : "clicks"}
                {now > 0 ? `, created ${relativeTime(link.created_at, now)}` : ""}.
              </li>
            );
          })}
        </ul>
      )}

      <p className="min-h-[18px] text-center text-[15px] leading-[18px] text-slate">
        {queue.length > 0 && (
          <>
            {queue.length} {queue.length === 1 ? "link" : "links"} in this browser ·{" "}
            <NextLink
              href="/dashboard"
              className="font-semibold text-navy underline decoration-1 underline-offset-4 transition-[text-underline-offset] duration-[120ms] hover:underline-offset-[6px]"
            >
              See them all
            </NextLink>
          </>
        )}
      </p>
    </motion.div>
  );
}
