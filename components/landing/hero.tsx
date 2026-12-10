import NextLink from "next/link";
import { HeroHeadline } from "./hero/hero-headline";
import { HeroSky } from "./hero/hero-sky";
import { HeroStage } from "./hero/hero-stage";

// Paper "Landing v1" › 1 Hero (S1 full sky). Server shell; the sky, headline and the
// working stage are client leaves. Motion: design/motion-spec.md › Hero.
export function Hero() {
  return (
    <section
      id="hero"
      aria-label="Shorten a link"
      className="relative isolate flex min-h-svh flex-col items-center overflow-hidden px-5 font-sans text-navy sm:px-10 lg:px-[72px]"
    >
      <HeroSky />

      <nav aria-label="Main" className="flex h-16 w-full shrink-0 items-center justify-between sm:h-24">
        <NextLink
          href="/"
          className="rounded-sm font-display text-[26px] leading-8 font-normal tracking-[-0.02em] italic focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
        >
          snip
        </NextLink>
        <div className="flex items-center gap-6 text-[15px] leading-[18px] sm:gap-9">
          <a
            href="#pricing"
            className="rounded-sm font-medium text-slate decoration-1 underline-offset-4 transition-[text-underline-offset] duration-[120ms] hover:underline hover:underline-offset-[6px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
          >
            Pricing
          </a>
          <NextLink
            href="/dashboard"
            className="rounded-sm font-semibold text-navy underline decoration-1 underline-offset-4 transition-[text-underline-offset] duration-[120ms] hover:underline-offset-[6px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-navy"
          >
            Your links
          </NextLink>
        </div>
      </nav>

      <div className="flex w-full flex-col items-center pt-[clamp(40px,10vh,110px)]">
        <HeroHeadline />
        <HeroStage />
      </div>
    </section>
  );
}
