import { Hero } from "@/components/landing/hero";
import { Pricing } from "@/components/landing/pricing";
import { Proof } from "@/components/landing/proof";
import { SiteFooter } from "@/components/landing/site-footer";
import { YourLinks } from "@/components/landing/your-links";
import { LiveProvider } from "@/components/live/live-provider";
import { SmoothScroll } from "@/components/motion/smooth-scroll";

// Server Component shell (Paper "Landing v1"). Sections that need live data are
// 'use client' leaves; LiveProvider opens the realtime feeds once for the page.
export default function Home() {
  return (
    <LiveProvider>
      <SmoothScroll>
        <div className="flex flex-1 flex-col bg-white font-sans text-navy antialiased">
          <main className="flex flex-1 flex-col">
            <Hero />
            <Proof />
            <YourLinks />
            <Pricing />
          </main>
          <SiteFooter />
        </div>
      </SmoothScroll>
    </LiveProvider>
  );
}
