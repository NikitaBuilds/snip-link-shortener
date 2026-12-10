"use client";

// The Pro card: sky background that lights up a beat after the card arrives, and the
// Yearly/Monthly toggle. Pro is not on sale: no checkout, the CTA is disabled.
import Image from "next/image";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { useState, type ReactNode } from "react";
import { DigitRoll } from "@/components/motion/digit-roll";
import { dur, ease, spring } from "@/lib/motion";
import { cn } from "@/lib/utils";

type Billing = "yearly" | "monthly";

const BILLING: Record<
  Billing,
  { label: string; amount: number; unit: string; spoken: string; note: string }
> = {
  yearly: {
    label: "Yearly",
    amount: 96,
    unit: "/yr",
    spoken: "per year",
    note: "Billed yearly",
  },
  monthly: {
    label: "Monthly",
    amount: 8,
    unit: "/mo",
    spoken: "per month",
    note: "Billed monthly",
  },
};

const USD = {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
} as const satisfies Intl.NumberFormatOptions;

/** Spec: the sky fades in "a beat later (200ms)" than the card, so it feels lit. */
const SKY_BEAT = 0.2;

export function ProPlan({ rows }: { rows: ReactNode }) {
  const reduce = useReducedMotion();
  const [billing, setBilling] = useState<Billing>("yearly");
  const price = BILLING[billing];

  // Inherits hidden/show from the surrounding <Reveal>.
  const sky: Variants = {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: reduce
        ? { duration: dur.xs }
        : { duration: dur.l, ease: ease.out, delay: SKY_BEAT },
    },
  };

  return (
    <article
      aria-labelledby="plan-pro"
      className="relative isolate flex h-full flex-col gap-7 overflow-hidden rounded-[28px] bg-sky-50 p-6 md:p-10"
    >
      <motion.div aria-hidden variants={sky} className="absolute inset-0 -z-10">
        <Image
          src="/sky/hero.webp"
          alt=""
          fill
          sizes="(min-width: 768px) 520px, 100vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-white/40" />
      </motion.div>

      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <div className="flex items-baseline gap-4">
          <h3
            id="plan-pro"
            className="font-display text-[32px]/10 font-normal italic text-navy"
          >
            Pro
          </h3>
          <div
            role="group"
            aria-label="Billing period"
            className="flex items-baseline gap-2.5"
          >
            {(Object.keys(BILLING) as Billing[]).map((key) => {
              const active = key === billing;
              return (
                <motion.button
                  key={key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setBilling(key)}
                  whileTap={reduce ? undefined : { scale: 0.97 }}
                  transition={spring.snappy}
                  className={cn(
                    "-my-2 cursor-pointer py-2 text-sm/4.5 focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy",
                    active
                      ? "font-semibold text-navy"
                      : "text-slate hover:text-navy",
                  )}
                >
                  {/* Bold copy reserves the width so the row never shifts on toggle. */}
                  <span className="relative grid">
                    <span
                      aria-hidden
                      className="invisible col-start-1 row-start-1 font-semibold"
                    >
                      {BILLING[key].label}
                    </span>
                    <span className="col-start-1 row-start-1">
                      {BILLING[key].label}
                    </span>
                    {active && (
                      <motion.span
                        layoutId="pricing-billing-underline"
                        aria-hidden
                        className="absolute inset-x-0 -bottom-0.5 h-px bg-navy"
                        transition={reduce ? { duration: 0 } : spring.snappy}
                      />
                    )}
                  </span>
                </motion.button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col items-end gap-1">
          <p className="font-display text-[44px]/13.5 font-light tracking-[-0.03em] text-navy">
            <span aria-hidden className="inline-flex items-baseline">
              <DigitRoll value={price.amount} format={USD} />
              <span className="ml-1 font-sans text-[15px]/4.5 tracking-normal text-slate">
                {price.unit}
              </span>
            </span>
            <span className="sr-only" aria-live="polite">
              ${price.amount} {price.spoken}
            </span>
          </p>
          <p className="text-sm/4.5 text-slate">{price.note}</p>
        </div>
      </header>

      {rows}

      <div className="mt-auto flex min-h-12 items-center">
        <div className="flex items-center gap-4">
          <button
            type="button"
            disabled
            aria-describedby="pro-coming-soon"
            className="inline-flex h-12 cursor-not-allowed items-center rounded-full bg-white/55 px-6.5 text-base/5 font-semibold text-navy/45 ring-1 ring-white/80 ring-inset"
          >
            Join the waitlist
          </button>
          <span
            id="pro-coming-soon"
            className="text-xs/4 font-semibold tracking-[0.08em] text-slate uppercase"
          >
            Coming soon
          </span>
        </div>
      </div>
    </article>
  );
}
