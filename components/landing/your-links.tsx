import { YourLinksPanel } from "@/components/landing/your-links/panel";

// Paper "Landing v1" › 3 Your links (C3a inset panel). Server shell; the live pile is a
// 'use client' leaf that reads the visitor's links from the React Query cache.
export function YourLinks() {
  return (
    <section id="links" aria-labelledby="your-links-heading" className="bg-white p-4 sm:p-6">
      <YourLinksPanel />
    </section>
  );
}
