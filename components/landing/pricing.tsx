// Paper "Landing v1" › 4 Pricing. Static: no checkout, nothing wired to billing.
// Free lists what the app does today; Pro is marked "Coming soon".
import { PlanRows, type PlanRow } from "@/components/landing/pricing/plan-rows";
import { ProPlan } from "@/components/landing/pricing/pro-plan";
import { Reveal } from "@/components/landing/pricing/reveal";
import { stagger } from "@/lib/motion";

// Free: true today (20 links an hour per visitor in app/actions.ts; stats cover 30 days).
const FREE_ROWS: PlanRow[] = [
  { label: "Short links", value: "20 an hour" },
  { label: "Custom names", value: "Yes" },
  { label: "Click stats", value: "Last 30 days" },
  { label: "Your own domain", value: null },
  { label: "Teammates", value: null },
];

const PRO_ROWS: PlanRow[] = [
  { label: "Short links", value: "Unlimited" },
  { label: "Custom names", value: "Yes" },
  { label: "Click stats", value: "Forever" },
  { label: "Your own domain", value: "Yes" },
  { label: "Teammates", value: "Up to 5" },
];

export function Pricing() {
  return (
    <section
      id="pricing"
      aria-labelledby="pricing-heading"
      className="bg-white px-4 py-20 sm:px-8 md:py-30"
    >
      <div className="mx-auto flex w-full max-w-[1040px] flex-col items-center gap-12 md:gap-16">
        <Reveal>
          <h2
            id="pricing-heading"
            className="text-center font-display text-[40px]/11 font-light tracking-[-0.035em] text-balance text-navy md:text-[64px]/17.5"
          >
            Free to start.
            <br />
            <em className="font-normal italic">Pro</em> when it counts.
          </h2>
        </Reveal>

        <div className="grid w-full gap-6 md:grid-cols-2">
          <Reveal distance="card" delay={stagger.text}>
            <article aria-labelledby="plan-free" className="flex h-full flex-col gap-7 p-6 md:p-10">
              <header className="flex items-baseline justify-between gap-4">
                <h3 id="plan-free" className="font-display text-[32px]/10 font-light text-navy">
                  Free
                </h3>
                <div className="flex flex-col items-end gap-1">
                  <p className="font-display text-[44px]/13.5 font-light tracking-[-0.03em] text-navy">
                    $0
                  </p>
                  <p className="text-sm/4.5 text-slate">Forever</p>
                </div>
              </header>
              <PlanRows rows={FREE_ROWS} tone="plain" />
              {/* Same row height as Pro's CTA row so both buttons sit on one line. */}
              <div className="mt-auto flex min-h-12 items-center">
                <a
                  href="#hero"
                  className="inline-flex h-12 items-center rounded-full bg-navy px-6.5 text-base/5 font-semibold text-white transition-[background-color,transform] duration-120 ease-out hover:bg-slate active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
                >
                  Start shortening
                </a>
              </div>
            </article>
          </Reveal>

          <Reveal distance="card" delay={stagger.text + stagger.items}>
            <ProPlan rows={<PlanRows rows={PRO_ROWS} tone="sky" />} />
          </Reveal>
        </div>

        <Reveal delay={stagger.text + 2 * stagger.items}>
          <p className="text-center text-base/5 text-pretty text-slate">
            Running links for a bigger team?{" "}
            <span className="font-display text-lg/5.5 italic text-navy">
              Team plans are coming soon.
            </span>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
