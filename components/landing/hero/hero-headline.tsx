"use client";

import { motion, useReducedMotion } from "motion/react";
import { blur, dur, ease, rise, stagger } from "@/lib/motion";

const START = 0.12;

/** "Long links, made / short and kind." Lines blur in and rise 16px, 60ms apart. */
export function HeroHeadline() {
  const reduce = useReducedMotion();

  // TODO(second pass): scroll-out fade. Opacity 1 → 0 over the first 40% of the hero's
  // height (useScroll on the section + useTransform), off under reduced motion.
  const line = (i: number) => ({
    initial: { opacity: 0, y: rise.text, filter: blur.from },
    animate: { opacity: 1, y: 0, filter: blur.to },
    transition: reduce
      ? { duration: dur.xs, y: { duration: 0 }, filter: { duration: 0 } }
      : { duration: dur.m, ease: ease.out, delay: START + i * stagger.text },
  });

  return (
    <h1 className="text-center font-display text-[44px] leading-[1.05] font-light tracking-[-0.035em] text-balance text-navy sm:text-[64px] lg:text-[88px] lg:leading-[92px]">
      <motion.span className="block" {...line(0)}>
        Long links, made
      </motion.span>
      <motion.span className="block font-normal italic" {...line(1)}>
        short and kind.
      </motion.span>
    </h1>
  );
}
