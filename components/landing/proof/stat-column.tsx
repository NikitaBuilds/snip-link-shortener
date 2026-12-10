"use client";

import type { ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { DigitRoll } from "@/components/motion/digit-roll";
import { dur, ease, fadeRise, reducedFade } from "@/lib/motion";

type Props = {
  /** Null while loading or if it failed. */
  value: number | null;
  failed: boolean;
  label: ReactNode;
  meta: ReactNode;
};

/** One supporting stat: Fraunces number, Inter label, muted meta line. */
export function StatColumn({ value, failed, label, meta }: Props) {
  const reduce = useReducedMotion();

  return (
    <motion.div
      variants={reduce ? reducedFade : fadeRise}
      className="flex flex-col border-t border-hairline pt-10 first:border-t-0 first:pt-0 md:border-t-0 md:pt-0"
    >
      {/* Slot keeps its 1em height whether loading, loaded or failed. */}
      <div className="mb-4 h-[1em] font-display text-[56px] leading-none font-light tracking-[-0.03em] text-navy">
        {value !== null ? (
          <motion.span
            className="inline-flex"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: reduce ? dur.xs : dur.s, ease: ease.out }}
          >
            <DigitRoll value={value} className="leading-none" />
          </motion.span>
        ) : failed ? null : (
          <span aria-hidden className="flex h-full items-center">
            <span className="h-[0.42em] w-[1.4em] rounded-full bg-sky-50" />
          </span>
        )}
      </div>
      <p className="font-sans text-base/6 text-slate">{label}</p>
      <p className="mt-1 font-sans text-sm/[18px] text-muted">{meta}</p>
    </motion.div>
  );
}
