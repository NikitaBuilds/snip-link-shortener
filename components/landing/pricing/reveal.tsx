"use client";

// Fade-up on first view (spec: "Scroll system"). The hidden state is the same with or
// without reduced motion, so server and client render identical styles; reduced motion
// only changes the transition: no movement, a short opacity fade.
import { motion, useReducedMotion, type Variants } from "motion/react";
import type { ReactNode } from "react";
import { dur, ease, revealViewport, rise } from "@/lib/motion";

type RevealProps = {
  children: ReactNode;
  className?: string;
  /** Seconds; use the `stagger` tokens. */
  delay?: number;
  /** Entrance distance: `text` (16px) or `card` (24px). */
  distance?: keyof typeof rise;
};

export function Reveal({ children, className, delay = 0, distance = "text" }: RevealProps) {
  const reduce = useReducedMotion();

  const variants: Variants = {
    hidden: { opacity: 0, y: rise[distance] },
    show: {
      opacity: 1,
      y: 0,
      transition: reduce
        ? { y: { duration: 0, delay }, opacity: { duration: dur.xs, delay } }
        : { duration: dur.m, ease: ease.out, delay },
    },
  };

  return (
    <motion.div
      className={className}
      variants={variants}
      initial="hidden"
      whileInView="show"
      viewport={revealViewport}
    >
      {children}
    </motion.div>
  );
}
