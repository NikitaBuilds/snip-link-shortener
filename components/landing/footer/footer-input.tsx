"use client";

// The last input. Same shared shorten flow as the hero; the result shows in the hero,
// so on success we glide there with Lenis (a jump with reduced motion, where Lenis is off).
import { useCallback } from "react";
import { useLenis } from "lenis/react";
import { ShortenInput } from "@/components/landing/shorten-input";

// cubic-bezier(0.22, 1, 0.36, 1) ≈ ease.out, as a Lenis easing function.
const easeOut = (t: number) => 1 - Math.pow(1 - t, 4);

export function FooterInput() {
  const lenis = useLenis();
  const onShortened = useCallback(() => {
    // Wait a frame so the hero has rendered the new result before we scroll to it.
    requestAnimationFrame(() => {
      const hero = document.getElementById("hero");
      if (!hero) return;
      if (lenis) lenis.scrollTo(hero, { duration: 1.4, easing: easeOut });
      else hero.scrollIntoView({ block: "start" });
    });
  }, [lenis]);

  return <ShortenInput source="footer" size="compact" onShortened={onShortened} />;
}
