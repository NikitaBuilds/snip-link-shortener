"use client";

// A living sky: crossfades through a short sequence of near-identical sky frames
// (public/sky/seq/1..5.webp) so the clouds seem to drift. Spec: design/motion-spec.md.
// - Ping-pong order (1→5→1) so the loop never jumps.
// - The new frame fades in over the old one (old stays opaque), so brightness never dips.
// - The whole layer drifts sideways (±8%) on a 36s mirrored loop, ~6px/s on desktop; transform + opacity only.
// - Pauses off-screen and in hidden tabs. Reduced motion: frame 1, static.
import Image from "next/image";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const FRAMES = [1, 2, 3, 4, 5].map((n) => `/sky/seq/${n}.webp`);
const ORDER = [0, 1, 2, 3, 4, 3, 2, 1]; // ping-pong, then repeats
// Near-continuous morph: each frame fades in over 3.5s and holds only 1s.
const HOLD_MS = 1000;
const FADE_S = 3.5;

export function SkySequence({
  className,
  priority = false,
}: {
  className?: string;
  priority?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.05 });
  const reduce = useReducedMotion();
  const [step, setStep] = useState(0);
  const [prev, setPrev] = useState<number | null>(null);
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const onVis = () => setVisible(document.visibilityState === "visible");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  const running = inView && visible && !reduce;

  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(
      () => {
        setPrev(ORDER[step]);
        setStep((s) => (s + 1) % ORDER.length);
      },
      HOLD_MS + FADE_S * 1000,
    );
    return () => window.clearTimeout(id);
  }, [running, step]);

  const current = reduce ? 0 : ORDER[step];

  return (
    <div ref={ref} aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <motion.div
        className="absolute inset-0"
        // A visible, steady drift: clouds travel ~16% of the width and back (mirrored, so the
        // loop never jumps), with a gentle rise. Scaled to 1.2 so the edges never show.
        initial={{ scale: 1.2, x: "8%", y: "0%" }}
        animate={running ? { x: ["8%", "-8%"], y: ["0%", "-2%"] } : undefined}
        transition={{ duration: 36, ease: "easeInOut", repeat: Infinity, repeatType: "mirror" }}
      >
        {FRAMES.map((src, i) => {
          const isCurrent = i === current;
          const isPrev = i === prev && !isCurrent;
          return (
            <motion.div
              key={src}
              className="absolute inset-0"
              style={{ zIndex: isCurrent ? 2 : isPrev ? 1 : 0 }}
              initial={false}
              animate={{ opacity: isCurrent || isPrev ? 1 : 0 }}
              transition={isCurrent ? { duration: FADE_S, ease: ease.inOut } : { duration: 0 }}
            >
              <Image
                src={src}
                alt=""
                fill
                sizes="100vw"
                // `priority` is deprecated in Next 16: eager + high fetch priority instead.
                loading={priority && i === 0 ? "eager" : undefined}
                fetchPriority={priority && i === 0 ? "high" : undefined}
                className="object-cover object-top"
              />
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
