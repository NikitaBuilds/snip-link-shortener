"use client";

import { useEffect, useState } from "react";
import {
  animate,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
} from "motion/react";
import { DigitRoll } from "@/components/motion/digit-roll";
import { dur, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";
import type { ThrottledCount } from "./use-throttled-count";

/** Spec: the big counter counts up once on first view, 1.2s ease.out. */
const COUNT_UP_S = 1.2;
/** Spec: "+N" floats up 12px and fades over 600ms. */
const PLUS = { rise: 12, duration: 0.6 } as const;

const fmt = new Intl.NumberFormat("en-US");

type Props = {
  count: ThrottledCount;
  /** True when the value can't be loaded: the number hides quietly. */
  failed: boolean;
  /** Has the counter been on screen yet (revealViewport)? */
  inView: boolean;
  className?: string;
};

/**
 * The huge Fraunces number. Loading: a muted bar in a 1em-tall slot.
 * First view: counts up from 0, right-aligned inside the final width so nothing
 * shifts. After that, live changes roll only the changed digits (DigitRoll)
 * with a small "+N" beside it.
 */
export function BigCounter({ count, failed, inView, className }: Props) {
  const reduce = useReducedMotion();
  const [counted, setCounted] = useState(false);
  const settled = Boolean(reduce) || counted;
  const value = count.value;

  const progress = useMotionValue(0);
  const [shownN, setShownN] = useState(0);
  // Re-renders only when the rounded integer changes.
  useMotionValueEvent(progress, "change", (v) => setShownN(Math.round(v)));
  const counting = inView && value !== null && !settled;

  useEffect(() => {
    if (!counting || value === null) return;
    // Retargets smoothly if a live update lands mid count-up.
    const controls = animate(progress, value, {
      duration: COUNT_UP_S,
      ease: ease.out,
      onComplete: () => setCounted(true),
    });
    return () => controls.stop();
  }, [counting, value, progress]);

  if (value === null && failed) return null;

  return (
    <div className={cn("relative h-[1em] leading-none", className)}>
      {value === null ? (
        <span aria-hidden className="flex h-full items-center justify-center">
          <span className="h-[0.42em] w-[1.6em] rounded-full bg-sky-50" />
        </span>
      ) : settled ? (
        <motion.span
          className="relative inline-flex"
          initial={reduce ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: dur.xs }}
        >
          <DigitRoll value={value} className="leading-none" />
          <PlusN tick={count.tick} delta={count.delta} reduce={Boolean(reduce)} />
        </motion.span>
      ) : (
        <span role="text" aria-label={fmt.format(value)} className="relative inline-flex">
          {/* Sizer: the final width, reserved before the count starts. */}
          <StaticDigits value={value} className="invisible" />
          <StaticDigits
            value={shownN}
            className={cn("absolute inset-y-0 right-0", !counting && "opacity-0")}
          />
        </span>
      )}
    </div>
  );
}

/** "+N" next to the counter, once per visual update. Out of flow: no layout shift. */
function PlusN({ tick, delta, reduce }: { tick: number; delta: number; reduce: boolean }) {
  // Mounted when the counter settles: whatever tick is current then has already happened.
  const [firstTick] = useState(tick);
  if (tick === firstTick || delta <= 0) return null;
  return (
    <motion.span
      key={tick}
      aria-hidden
      className="pointer-events-none absolute top-[0.14em] left-full ml-3 font-sans text-base leading-none font-medium tabular-nums text-live-green"
      initial={{ opacity: 0, y: 0 }}
      animate={
        reduce
          ? { opacity: [0, 1, 1, 0] }
          : { opacity: [0, 1, 0], y: -PLUS.rise }
      }
      transition={
        reduce
          ? { duration: 1.2, times: [0, 0.1, 0.8, 1] }
          : { duration: PLUS.duration, ease: ease.out }
      }
    >
      +{fmt.format(delta)}
    </motion.span>
  );
}

/**
 * Same box model as DigitRoll (each digit in a "0"-wide, 1em-tall cell) but with
 * no animation, so the count-up hands over to DigitRoll without a pixel of shift
 * even where the font's figures aren't truly tabular.
 */
function StaticDigits({ value, className }: { value: number; className?: string }) {
  const chars = fmt.format(value).split("");
  return (
    <span aria-hidden className={cn("inline-flex leading-none tabular-nums", className)}>
      {chars.map((ch, i) => {
        const pos = chars.length - i;
        if (ch < "0" || ch > "9") return <span key={`s${pos}`}>{ch}</span>;
        return (
          <span
            key={`d${pos}`}
            className="relative inline-block overflow-hidden"
            style={{ height: "1em", lineHeight: 1 }}
          >
            <span className="invisible">0</span>
            <span className="absolute inset-0">{ch}</span>
          </span>
        );
      })}
    </span>
  );
}
