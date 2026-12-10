// Shared motion tokens for the landing page. Spec: design/motion-spec.md.
// Import these instead of writing easing/duration numbers in components.
import type { Transition } from "motion/react";

export const ease = {
  out: [0.22, 1, 0.36, 1],
  inOut: [0.65, 0, 0.35, 1],
  in: [0.55, 0, 1, 0.45],
} as const;

export const spring = {
  soft: { type: "spring", stiffness: 220, damping: 30, mass: 1 },
  snappy: { type: "spring", stiffness: 420, damping: 34 },
} as const satisfies Record<string, Transition>;

/** Durations in seconds (motion uses seconds). */
export const dur = { xs: 0.12, s: 0.24, m: 0.45, l: 0.7 } as const;

export const stagger = { text: 0.06, items: 0.04 } as const;

export const rise = { text: 16, card: 24 } as const;

export const blur = { from: "blur(8px)", to: "blur(0px)" } as const;

/** Reveal once, when ~a third of the element is on screen. */
export const revealViewport = { once: true, amount: 0.35 } as const;

/** Fade + rise + blur entrance, for headlines and the short link. */
export const blurRise = {
  hidden: { opacity: 0, y: rise.text, filter: blur.from },
  show: {
    opacity: 1,
    y: 0,
    filter: blur.to,
    transition: { duration: dur.m, ease: ease.out },
  },
} as const;

/** Plain fade + rise, for supporting copy, rows and cards. */
export const fadeRise = {
  hidden: { opacity: 0, y: rise.text },
  show: { opacity: 1, y: 0, transition: { duration: dur.m, ease: ease.out } },
} as const;

/** Parent variant that staggers its children. */
export function staggerChildren(each: number = stagger.text, delay = 0) {
  return {
    hidden: {},
    show: { transition: { staggerChildren: each, delayChildren: delay } },
  } as const;
}

/** Reduced-motion versions: opacity only, short. */
export const reducedFade = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: dur.xs } },
} as const;
