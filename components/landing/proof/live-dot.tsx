"use client";

import { motion, useReducedMotion } from "motion/react";
import type { LiveStatus } from "@/components/live/live-source";
import { dur, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** One soft pulse per real update (spec: scale 1 → 1.8, opacity 0.6 → 0, 900ms). */
const PULSE = { scale: 1.8, opacity: 0.6, duration: 0.9 } as const;

/**
 * Green when the realtime feed is live, grey and still otherwise.
 * `pulseKey` changes once per real update; each change plays exactly one pulse.
 */
export function LiveDot({ status, pulseKey }: { status: LiveStatus; pulseKey: number }) {
  const reduce = useReducedMotion();
  const live = status === "live";

  return (
    <span className="relative inline-flex size-1.75 shrink-0">
      <span
        aria-hidden
        className={cn(
          "absolute inset-0 rounded-full transition-colors",
          live ? "bg-live-green" : "bg-muted",
        )}
        style={{ transitionDuration: `${dur.s}s` }}
      />
      {pulseKey > 0 && !reduce ? (
        // Remounts (and pulses) only when the key changes. Hidden rather than
        // unmounted while not live, so reconnecting doesn't replay a pulse.
        <motion.span
          key={pulseKey}
          aria-hidden
          className={cn("absolute inset-0 rounded-full bg-live-green", !live && "hidden")}
          initial={{ scale: 1, opacity: PULSE.opacity }}
          animate={{ scale: PULSE.scale, opacity: 0 }}
          transition={{ duration: PULSE.duration, ease: ease.out }}
        />
      ) : null}
      <span className="sr-only">{live ? "Live:" : "Not live right now:"}</span>
    </span>
  );
}
