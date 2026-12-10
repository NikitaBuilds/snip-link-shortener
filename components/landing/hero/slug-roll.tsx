"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AnimatePresence, motion, useInView, useReducedMotion } from "motion/react";
import { dur, ease } from "@/lib/motion";

/** Labelled examples, not data. */
export const SLUG_EXAMPLES = ["winter-menu", "launch-day", "wedding-rsvp"] as const;
export const LONGEST_EXAMPLE = "wedding-rsvp";
const CYCLE_MS = 2400;

// Side words are 28px against a 60px centre (design), drawn with scale so only transforms move.
const SIDE = 28 / 60;
// y positions in em of the centre size: column of 30 / 66 / 30px rows with 2px gaps.
const SLOTS = {
  [-2]: { y: "-1.133em", scale: SIDE, opacity: 0 },
  [-1]: { y: "-0.3em", scale: SIDE, opacity: 0.18 },
  0: { y: "0.533em", scale: 1, opacity: 1 },
  1: { y: "1.367em", scale: SIDE, opacity: 0.18 },
  2: { y: "2.2em", scale: SIDE, opacity: 0 },
} as const;

const subscribeVisibility = (cb: () => void) => {
  document.addEventListener("visibilitychange", cb);
  return () => document.removeEventListener("visibilitychange", cb);
};
function usePageVisible() {
  return useSyncExternalStore(
    subscribeVisibility,
    () => document.visibilityState === "visible",
    () => true,
  );
}

/**
 * The vertical roll of example slugs after "snip.to/". Cycles every 2.4s; the outgoing
 * word slides up and fades, the next rises from below. Pauses when `paused`, off-screen,
 * in a hidden tab, or under reduced motion. Font size comes from the parent.
 */
export function SlugRoll({ paused }: { paused: boolean }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref);
  const visible = usePageVisible();
  const [tick, setTick] = useState(1);
  const running = !paused && !reduce && inView && visible;

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTick((t) => t + 1), CYCLE_MS);
    return () => clearInterval(timer);
  }, [running]);

  const slots = [tick - 1, tick, tick + 1];

  return (
    <span
      ref={ref}
      aria-hidden
      className="relative block h-[2.1667em] font-display font-normal tracking-[-0.02em] italic text-navy"
    >
      {/* Sizer: reserves the widest example's width. */}
      <span className="invisible block leading-[1.1]">{LONGEST_EXAMPLE}</span>
      <AnimatePresence initial={false}>
        {slots.map((k) => {
          const slot = (k - tick) as -1 | 0 | 1;
          return (
            <motion.span
              key={k}
              className="absolute top-0 left-0 block origin-left leading-[1.1] whitespace-nowrap"
              initial={SLOTS[2]}
              animate={SLOTS[slot]}
              exit={SLOTS[-2]}
              transition={{ duration: dur.m, ease: ease.inOut }}
            >
              {SLUG_EXAMPLES[((k % 3) + 3) % 3]}
            </motion.span>
          );
        })}
      </AnimatePresence>
    </span>
  );
}
