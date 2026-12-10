import Link from "next/link";
import { FooterFrame } from "@/components/landing/footer/footer-frame";
import { FooterInput } from "@/components/landing/footer/footer-input";
import { Reveal } from "@/components/landing/pricing/reveal";
import { stagger } from "@/lib/motion";

// Paper "Landing v1" › 5 Footer. Only links to routes that exist.
const link =
  "underline decoration-transparent decoration-1 underline-offset-2 transition-[text-decoration-color,text-underline-offset] duration-120 ease-out hover:decoration-current hover:underline-offset-4";

export function SiteFooter() {
  return (
    <FooterFrame
      intro={
        <>
          <Reveal>
            <h2 className="text-center font-display text-3xl/9 font-light tracking-[-0.02em] text-navy md:text-[40px]/12">
              One more for the road?
            </h2>
          </Reveal>
          <Reveal delay={stagger.text} className="flex w-full max-w-xl justify-center">
            <FooterInput />
          </Reveal>
        </>
      }
      nav={
        <Reveal className="w-full">
          <div className="flex w-full flex-col gap-4 border-t border-[#BFD3EE] pt-5 sm:flex-row sm:items-center sm:justify-between">
            <nav aria-label="Footer">
              <ul className="flex flex-wrap gap-x-8 gap-y-3 text-sm/4.5 text-navy">
                <li>
                  <a href="#pricing" className={link}>
                    Pricing
                  </a>
                </li>
                <li>
                  <Link href="/dashboard" className={link}>
                    Your links
                  </Link>
                </li>
                <li>
                  <Link href="/report" className={link}>
                    Report a link
                  </Link>
                </li>
              </ul>
            </nav>
            <p className="text-sm/4.5 text-slate">© 2026 snip</p>
          </div>
        </Reveal>
      }
    />
  );
}
