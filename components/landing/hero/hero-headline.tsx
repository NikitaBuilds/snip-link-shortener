"use client";

import { motion, useReducedMotion } from "motion/react";
import { dur, ease } from "@/lib/motion";

const START = 0.15;
const LINE_GAP = 0.12;

/**
 * "Long links, made / short and kind." Each line rises out of its own mask (an editorial
 * line reveal), the italic line a beat later, word by word.
 */
export function HeroHeadline() {
  const reduce = useReducedMotion();

  // TODO(second pass): scroll-out fade. Opacity 1 → 0 over the first 40% of the hero's
  // height (useScroll on the section + useTransform), off under reduced motion.
  const rise = (delay: number) =>
    reduce
      ? {
          initial: { opacity: 0 },
          animate: { opacity: 1 },
          transition: { duration: dur.xs },
        }
      : {
          initial: { y: "110%", rotate: 2 },
          animate: { y: "0%", rotate: 0 },
          transition: { duration: 1, ease: ease.out, delay },
        };

  const words = ["short", "and", "kind."];

  return (
    <h1 className="text-center font-display text-[44px] leading-[1.05] font-light tracking-[-0.035em] text-balance text-navy sm:text-[64px] lg:text-[88px] lg:leading-[92px]">
      <span className="sr-only">Long links, made short and kind.</span>
      <span aria-hidden className="block overflow-hidden pb-[0.08em]">
        <motion.span className="block origin-bottom-left" {...rise(START)}>
          Long links, made
        </motion.span>
      </span>
      <span aria-hidden className="-mt-[0.08em] block overflow-hidden pb-[0.12em] font-normal italic">
        {words.map((w, i) => (
          <motion.span
            key={w}
            className="inline-block origin-bottom-left pr-[0.06em]"
            {...rise(START + LINE_GAP + 0.08 + i * 0.07)}
          >
            {w}
            {i < words.length - 1 ? "\u00a0" : ""}
          </motion.span>
        ))}
      </span>
    </h1>
  );
}
