"use client";

// The <footer> and its one big scroll moment: the "snip" wordmark rises (translateY
// 40% → 0) and fades in over the last stretch of the page. Transform and opacity only.
// Reduced motion: a CSS media query pins it static and visible (no hydration mismatch).
import { motion, useScroll, useSpring, useTransform } from "motion/react";
import { useRef, type ReactNode } from "react";
import { spring } from "@/lib/motion";
import { SkySequence } from "@/components/motion/sky-sequence";

/** Footer scroll progress where the rise starts, and where the wordmark is fully opaque. */
const RISE_FROM = 0.4;
const OPAQUE_AT = 0.9;

export function FooterFrame({ intro, nav }: { intro: ReactNode; nav: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  // 0 when the footer's top enters the viewport, 1 at the very end of the page.
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  // Smooths stepped mouse-wheel input so the rise never jitters.
  const progress = useSpring(scrollYProgress, {
    stiffness: spring.soft.stiffness,
    damping: spring.soft.damping,
    mass: spring.soft.mass,
    restDelta: 0.001,
  });
  const y = useTransform(progress, [RISE_FROM, 1], ["40%", "0%"]);
  const opacity = useTransform(progress, [RISE_FROM, OPAQUE_AT], [0, 1]);

  return (
    <footer
      ref={ref}
      id="footer"
      className="relative isolate overflow-clip bg-sky-100 px-4 pt-20 pb-8 font-sans text-navy sm:px-8 md:px-18 md:pt-27.5 md:pb-10"
    >
      {/* Living sky, washed to white at the top so it meets Pricing softly. */}
      <SkySequence className="-z-10" />
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-b/oklab from-white via-white/70 via-30% to-white/0 to-70%" />
      <div className="mx-auto flex w-full max-w-[1296px] flex-col items-center gap-6">
        <div className="flex w-full flex-col items-center gap-5">{intro}</div>
        <motion.p
          aria-hidden
          style={{ y, opacity }}
          className="font-display text-[clamp(9rem,40vw,23.75rem)] leading-[1.105] font-normal tracking-tighter whitespace-nowrap text-navy italic select-none will-change-transform motion-reduce:transform-none! motion-reduce:opacity-100!"
        >
          snip
        </motion.p>
        {nav}
      </div>
    </footer>
  );
}
