"use client";

// A living sky: crossfades through a short sequence of near-identical sky frames
// (public/sky/seq/1..5.webp) so the clouds seem to drift. Spec: design/motion-spec.md.
// - Ping-pong order (1→5→1) so the loop never jumps.
// - The new frame fades in over the old one (old stays opaque), so brightness never dips.
// - A very slow scale breath on the whole layer; transform + opacity only.
// - Pauses off-screen and in hidden tabs. Reduced motion: frame 1, static.
import Image from "next/image";
import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

const FRAMES = [1, 2, 3, 4, 5].map((n) => `/sky/seq/${n}.webp`);
const ORDER = [0, 1, 2, 3, 4, 3, 2, 1]; // ping-pong, then repeats
const HOLD_MS = 2600;
const FADE_S = 2.4;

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
        // A slow breath + drift, scaled past the edges so they never show.
        initial={{ scale: 1.03 }}
        animate={running ? { scale: [1.03, 1.06, 1.03], x: ["0%", "-1.2%", "0%"] } : undefined}
        transition={{ duration: 32, ease: ease.inOut, repeat: Infinity }}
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
