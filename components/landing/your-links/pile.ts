"use client";

// Pile geometry, ordering and small formatting helpers for the Your links section.
// Paper "Landing v1" › 3 Your links (C3a inset panel). Spec: design/motion-spec.md › Your links.
import { useSyncExternalStore } from "react";
import { shortUrl, type Link } from "@/components/dashboard/queries";

/** At most this many cards are visible; the rest wait in the queue. */
export const PILE_MAX = 4;

/**
 * Per-slot look, front (0) to back (3). Every card has the front card's box; back cards
 * shrink with a transform (Paper widths 840 → 776 → 708 → 640) and peek out above the
 * front card by the `bottom` offset. Slot positions live in CSS so `layout` can animate
 * a card from one slot to the next.
 */
export const SLOTS = [
  { scale: 1, opacity: 1, shadow: 1, place: "bottom-0" },
  { scale: 776 / 840, opacity: 1, shadow: 0.5, place: "bottom-[38px] sm:bottom-[60px]" },
  { scale: 708 / 840, opacity: 0.75, shadow: 0.45, place: "bottom-[74px] sm:bottom-[116px]" },
  { scale: 640 / 840, opacity: 0.55, shadow: 0.4, place: "bottom-[108px] sm:bottom-[168px]" },
] as const;

/** Pile height for 1–4 cards: the card plus the peeks of the cards behind it. */
export const PILE_HEIGHT = [
  "h-[260px] sm:h-[292px]",
  "h-[298px] sm:h-[352px]",
  "h-[334px] sm:h-[408px]",
  "h-[368px] sm:h-[460px]",
] as const;

/**
 * The pile's queue, newest first. The card in slot i is `queue[i]` for i < PILE_MAX.
 * TODO(loop): the second pass rotates this queue (front sinks, the pile steps forward,
 * the next link drops into the back slot), jumps useShorten().lastLink to the front with
 * a 6s hold, and pauses on hover/focus-within, off-screen and hidden tab.
 */
export function pileQueue(links: Link[] | undefined, lastLink: Link | undefined): Link[] {
  const list = links ?? [];
  // The just-created link can reach us before the list refetch does.
  if (lastLink && !list.some((link) => link.id === lastLink.id)) return [lastLink, ...list];
  return list;
}

/** "snip.to/" and "code" for a short link, split so the code can be set in italic. */
export function shortParts(code: string): { host: string; code: string } {
  const full = shortUrl(code).replace(/^https?:\/\//, "");
  return { host: full.slice(0, full.length - code.length), code };
}

/** A destination without the noise: no scheme, no www., no trailing slash. */
export function prettyDestination(url: string): string {
  return url
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/\/$/, "");
}

const rtf = new Intl.RelativeTimeFormat("en", { numeric: "auto" });
const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["year", 31_557_600],
  ["month", 2_629_800],
  ["week", 604_800],
  ["day", 86_400],
  ["hour", 3_600],
  ["minute", 60],
];

/** "just now", "5 minutes ago", "yesterday" … `now` comes from useNow(). */
export function relativeTime(iso: string, now: number): string {
  const seconds = (now - Date.parse(iso)) / 1000;
  if (seconds < 60) return "just now";
  for (const [unit, size] of UNITS) {
    if (seconds >= size) return rtf.format(-Math.floor(seconds / size), unit);
  }
  return "just now";
}

// One shared minute clock for every card.
const listeners = new Set<() => void>();
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;

function subscribeNow(listener: () => void) {
  listeners.add(listener);
  if (!timer) {
    now = Date.now();
    timer = setInterval(() => {
      now = Date.now();
      listeners.forEach((l) => l());
    }, 60_000);
  }
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && timer) {
      clearInterval(timer);
      timer = undefined;
    }
  };
}

function getNow() {
  if (now === 0) now = Date.now();
  return now;
}

/** Current time, refreshed every minute. 0 during server render. */
export function useNow(): number {
  return useSyncExternalStore(subscribeNow, getNow, () => 0);
}

/** Scroll to the hero and put the caret in its input. */
export function focusHeroInput(reduceMotion: boolean) {
  const hero = document.getElementById("hero");
  const input =
    document.getElementById("url-hero") ?? hero?.querySelector<HTMLInputElement>("input");
  hero?.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  input?.focus({ preventScroll: true });
}
