"use client";

// Rolls a number digit by digit: only digits that changed move.
// Used for live click counts, the Proof counters and pricing. Spec: design/motion-spec.md.
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { dur, ease } from "@/lib/motion";
import { cn } from "@/lib/utils";

type DigitRollProps = {
  value: number;
  /** Intl format options, e.g. { style: "currency", currency: "USD" }. Grouping is on by default. */
  format?: Intl.NumberFormatOptions;
  locale?: string;
  className?: string;
  /** Accessible label; defaults to the formatted value. */
  "aria-label"?: string;
};

export function DigitRoll({
  value,
  format,
  locale = "en-US",
  className,
  "aria-label": ariaLabel,
}: DigitRollProps) {
  const reduce = useReducedMotion();
  const text = new Intl.NumberFormat(locale, format).format(value);
  // Key characters from the right so the ones/tens/... positions stay stable as the number grows.
  const chars = text.split("");

  return (
    <span
      className={cn("inline-flex tabular-nums", className)}
      aria-label={ariaLabel ?? text}
      role="text"
    >
      {chars.map((ch, i) => {
        const pos = chars.length - i;
        const isDigit = ch >= "0" && ch <= "9";
        if (!isDigit) {
          return (
            <span key={`s${pos}`} aria-hidden>
              {ch}
            </span>
          );
        }
        return (
          <span
            key={`d${pos}`}
            aria-hidden
            className="relative inline-block overflow-hidden"
            style={{ height: "1em", lineHeight: 1 }}
          >
            {/* Invisible sizer keeps the width stable while digits move. */}
            <span className="invisible">0</span>
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={ch}
                className="absolute inset-0"
                initial={reduce ? { opacity: 0 } : { y: "100%", opacity: 0 }}
                animate={{ y: "0%", opacity: 1 }}
                exit={reduce ? { opacity: 0 } : { y: "-100%", opacity: 0 }}
                transition={{ duration: reduce ? dur.xs : 0.3, ease: ease.inOut }}
              >
                {ch}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </span>
  );
}
