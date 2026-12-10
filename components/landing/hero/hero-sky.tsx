"use client";

import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { SkySequence } from "@/components/motion/sky-sequence";
import { dur, ease } from "@/lib/motion";

/**
 * Full-bleed living sky (crossfading cloud frames, see SkySequence). Settles in on load
 * (1.04 → 1 with a fade), then drifts at 0.3× scroll as the hero leaves. Fades to white
 * at the bottom. Transform + opacity only; reduced motion: static frame, no parallax.
 */
export function HeroSky() {
  const reduce = useReducedMotion();
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 1000], [0, reduce ? 0 : 300]);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden bg-sky-50">
      <motion.div className="absolute inset-0 will-change-transform" style={{ y }}>
        <motion.div
          className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.04 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={reduce ? { duration: dur.xs } : { duration: 1.1, ease: ease.out }}
        >
          <SkySequence priority />
        </motion.div>
      </motion.div>
      <div className="absolute inset-0 bg-linear-to-b from-white/0 via-white/0 via-55% to-white" />
    </div>
  );
}
