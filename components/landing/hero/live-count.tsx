"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DigitRoll } from "@/components/motion/digit-roll";
import { useLiveStatus } from "@/components/live/live-provider";
import { ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

/** "N clicks · live" with a green dot that pulses once per real change. */
export function LiveCount({ count }: { count: number }) {
  const reduce = useReducedMotion();
  const { links } = useLiveStatus();
  const live = links === "live";

  // Count real changes during render (no effect): each increase queues one pulse.
  const [prev, setPrev] = useState(count);
  const [pulse, setPulse] = useState(0);
  if (count !== prev) {
    setPrev(count);
    if (count > prev) setPulse((p) => p + 1);
  }

  const label = live ? "live" : links === "connecting" ? "connecting" : "offline";

  return (
    <span className="inline-flex items-center gap-2 font-sans text-base leading-5 text-slate">
      <span aria-hidden className="relative inline-block size-[7px] shrink-0">
        <span
          className={cn(
            "absolute inset-0 rounded-full",
            live ? "bg-live-green" : "bg-muted/60",
          )}
        />
        {live && !reduce && pulse > 0 && (
          <motion.span
            key={pulse}
            className="absolute inset-0 rounded-full bg-live-green"
            initial={{ scale: 1, opacity: 0.6 }}
            animate={{ scale: 1.8, opacity: 0 }}
            transition={{ duration: 0.9, ease: ease.out }}
          />
        )}
      </span>
      <span className="inline-flex items-baseline gap-1">
        <DigitRoll value={count} className="leading-5" />
        <span>
          {count === 1 ? "click" : "clicks"} · {label}
        </span>
      </span>
    </span>
  );
}
