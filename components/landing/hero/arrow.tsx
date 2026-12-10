"use client";

import { motion, useReducedMotion } from "motion/react";
import { dur, ease } from "@/lib/motion";

/** Thin down arrow (14×34). `draw` draws the shaft, then the head; otherwise static. */
export function DownArrow({ draw = false, delay = 0 }: { draw?: boolean; delay?: number }) {
  const reduce = useReducedMotion();
  const animated = draw && !reduce;
  return (
    <svg width="14" height="34" viewBox="0 0 14 34" aria-hidden className="shrink-0 text-muted">
      <motion.path
        d="M7 2v28"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={animated ? { pathLength: 0 } : false}
        animate={{ pathLength: 1 }}
        transition={{ duration: 0.3, ease: ease.out, delay }}
      />
      <motion.path
        d="M2 25l5 6 5-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={animated ? { pathLength: 0, opacity: 0 } : false}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: dur.s, ease: ease.out, delay: delay + 0.22 }}
      />
    </svg>
  );
}
